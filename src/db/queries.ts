import crypto from 'node:crypto';
import { and, desc, eq, inArray, isNotNull, ne, sql } from 'drizzle-orm';
import { getDb, getPool, getPostgresConfigError, isPostgresConfigured } from './index.ts';
import {
  appointments,
  labResults,
  patients,
  physicianAvailability,
  physicians,
  samples,
  testOrders,
  testTypes,
  users,
} from './schema.ts';
import type {
  AppointmentStatus,
  BookingSource,
  Gender,
  MediTraceDatabase,
  ResultFlag,
  SampleStatus,
  StaffRole,
  UserAccount,
  UserRole,
} from '../types/meditrace.ts';

const OWNER_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'alixhundred@gmail.com').toLowerCase();

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function requireConfiguredDb() {
  if (!isPostgresConfigured()) {
    throw new HttpError(503, getPostgresConfigError());
  }
  return getDb();
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function padRef(prefix: string, num: number): string {
  return `${prefix}-${String(num).padStart(6, '0')}`;
}

function isoDateDaysOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

function isoMonthDate(monthsAgo: number, day = 15): string {
  const d = new Date();
  d.setMonth(d.getMonth() - monthsAgo);
  d.setDate(Math.min(day, 28));
  return d.toISOString().slice(0, 10);
}

function toSafeUser(row: typeof users.$inferSelect): UserAccount {
  return {
    user_id: row.user_id,
    uid: row.uid ?? null,
    email: row.email ?? null,
    username: row.username,
    full_name: row.full_name,
    role: row.role as UserRole,
    is_active: Boolean(row.is_active),
    created_at: row.created_at,
  };
}

let seedPromise: Promise<void> | null = null;

async function ensureTablesExist(): Promise<void> {
  const pool = getPool();
  const ddlStatements = [
    `CREATE TABLE IF NOT EXISTS users (
      user_id SERIAL PRIMARY KEY,
      uid VARCHAR(191) UNIQUE,
      email VARCHAR(191),
      username VARCHAR(100) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      full_name VARCHAR(150) NOT NULL,
      role VARCHAR(50) NOT NULL,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at VARCHAR(32) NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS patients (
      patient_id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES users(user_id),
      first_name VARCHAR(100) NOT NULL,
      last_name VARCHAR(100) NOT NULL,
      date_of_birth VARCHAR(32) NOT NULL,
      gender VARCHAR(20) NOT NULL,
      phone VARCHAR(40) NOT NULL,
      email VARCHAR(191),
      address TEXT,
      registered_at VARCHAR(32) NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS physicians (
      physician_id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES users(user_id),
      full_name VARCHAR(150) NOT NULL,
      specialization VARCHAR(120) NOT NULL,
      phone VARCHAR(40),
      consultation_fee INTEGER NOT NULL DEFAULT 1500,
      is_active BOOLEAN NOT NULL DEFAULT TRUE
    )`,
    `CREATE TABLE IF NOT EXISTS physician_availability (
      availability_id SERIAL PRIMARY KEY,
      physician_id INTEGER NOT NULL REFERENCES physicians(physician_id),
      day_of_week INTEGER NOT NULL,
      start_time VARCHAR(16) NOT NULL,
      end_time VARCHAR(16) NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS appointments (
      appointment_id SERIAL PRIMARY KEY,
      patient_id INTEGER NOT NULL REFERENCES patients(patient_id),
      physician_id INTEGER NOT NULL REFERENCES physicians(physician_id),
      booked_by INTEGER REFERENCES users(user_id),
      appointment_date VARCHAR(32) NOT NULL,
      start_time VARCHAR(16) NOT NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'Scheduled',
      reason TEXT,
      diagnosis TEXT,
      booking_source VARCHAR(32) NOT NULL DEFAULT 'Call',
      created_at VARCHAR(32) NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS test_types (
      test_type_id SERIAL PRIMARY KEY,
      test_name VARCHAR(150) NOT NULL UNIQUE,
      sample_type VARCHAR(40) NOT NULL,
      unit VARCHAR(40),
      reference_range VARCHAR(120),
      price INTEGER NOT NULL DEFAULT 0,
      turnaround_hrs INTEGER NOT NULL DEFAULT 24
    )`,
    `CREATE TABLE IF NOT EXISTS test_orders (
      order_id SERIAL PRIMARY KEY,
      order_ref VARCHAR(40) NOT NULL UNIQUE,
      appointment_id INTEGER NOT NULL REFERENCES appointments(appointment_id),
      physician_id INTEGER NOT NULL REFERENCES physicians(physician_id),
      test_type_id INTEGER NOT NULL REFERENCES test_types(test_type_id),
      ordered_at VARCHAR(32) NOT NULL,
      status VARCHAR(40) NOT NULL DEFAULT 'Ordered',
      clinical_note TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS samples (
      sample_id SERIAL PRIMARY KEY,
      barcode VARCHAR(40) NOT NULL UNIQUE,
      order_id INTEGER NOT NULL UNIQUE REFERENCES test_orders(order_id),
      collected_by INTEGER REFERENCES users(user_id),
      collected_at VARCHAR(32),
      status VARCHAR(40) NOT NULL DEFAULT 'Pending Collection',
      remarks TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS lab_results (
      result_id SERIAL PRIMARY KEY,
      order_id INTEGER NOT NULL UNIQUE REFERENCES test_orders(order_id),
      result_value VARCHAR(150) NOT NULL,
      flag VARCHAR(32) NOT NULL DEFAULT 'Normal',
      remarks TEXT,
      entered_by INTEGER REFERENCES users(user_id),
      entered_at VARCHAR(32) NOT NULL
    )`,
  ];

  for (const ddl of ddlStatements) {
    await pool.query(ddl);
  }
}

export async function ensureSeedData(): Promise<void> {
  const db = requireConfiguredDb();
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    try {
      await ensureTablesExist();

      await ensureDemoAccountPasswords(db);
      const existingDocs = await db.select({ id: physicians.physician_id }).from(physicians).limit(1);
      if (existingDocs.length > 0) return;

      const today = isoDateDaysOffset(0);
      const yesterday = isoDateDaysOffset(-1);
      const twoDaysAgo = isoDateDaysOffset(-2);
      const threeDaysAgo = isoDateDaysOffset(-3);
      const fourDaysAgo = isoDateDaysOffset(-4);
      const fiveDaysAgo = isoDateDaysOffset(-5);
      const tomorrow = isoDateDaysOffset(1);

      await db.transaction(async (tx) => {
        const checkAgain = await tx.select({ id: physicians.physician_id }).from(physicians).limit(1);
        if (checkAgain.length > 0) return;

        const adminHash = hashPassword('admin123');
        const recepHash = hashPassword('recep123');
        const docHash = hashPassword('doc123');
        const techHash = hashPassword('tech123');
        const patHash = hashPassword('pat123');

        const seedUsersData = [
          { username: 'admin', email: OWNER_ADMIN_EMAIL, password_hash: adminHash, full_name: 'Clinic Administrator', role: 'Administrator', is_active: true, created_at: isoMonthDate(5, 1) },
          { username: 'recep1', email: null, password_hash: recepHash, full_name: 'Sana Malik', role: 'Receptionist', is_active: true, created_at: isoMonthDate(5, 1) },
          { username: 'dr.ahmed', email: null, password_hash: docHash, full_name: 'Dr. Ahmed Raza', role: 'Physician', is_active: true, created_at: isoMonthDate(5, 1) },
          { username: 'dr.fatima', email: null, password_hash: docHash, full_name: 'Dr. Fatima Siddiqui', role: 'Physician', is_active: true, created_at: isoMonthDate(5, 1) },
          { username: 'dr.kamran', email: null, password_hash: docHash, full_name: 'Dr. Kamran Ali', role: 'Physician', is_active: true, created_at: isoMonthDate(5, 1) },
          { username: 'tech1', email: null, password_hash: techHash, full_name: 'Imran Qureshi', role: 'LabTechnician', is_active: true, created_at: isoMonthDate(5, 1) },
          { username: 'tech2', email: null, password_hash: techHash, full_name: 'Hina Baig', role: 'LabTechnician', is_active: true, created_at: isoMonthDate(5, 1) },
          { username: 'pat_1', email: 'ali.khan@example.com', password_hash: patHash, full_name: 'Ali Khan', role: 'Patient', is_active: true, created_at: isoMonthDate(4, 10) },
          { username: 'pat_2', email: 'ayesha.noor@example.com', password_hash: patHash, full_name: 'Ayesha Noor', role: 'Patient', is_active: true, created_at: isoMonthDate(3, 12) },
          { username: 'pat_3', email: null, password_hash: patHash, full_name: 'Ali Hassan', role: 'Patient', is_active: true, created_at: isoMonthDate(2, 8) },
          { username: 'pat_4', email: null, password_hash: patHash, full_name: 'Zainab Fatima', role: 'Patient', is_active: true, created_at: isoMonthDate(2, 19) },
          { username: 'pat_5', email: 'bilal.a@example.com', password_hash: patHash, full_name: 'Bilal Ahmed', role: 'Patient', is_active: true, created_at: isoMonthDate(1, 5) },
          { username: 'pat_6', email: null, password_hash: patHash, full_name: 'Maryam Sheikh', role: 'Patient', is_active: true, created_at: isoMonthDate(0, 2) },
        ];

        const insertedUsers = await tx
          .insert(users)
          .values(seedUsersData)
          .returning({ id: users.user_id });
        const userIds = insertedUsers.map((r) => r.id);

        const recepUserId = userIds[1];
        const drAhmedUserId = userIds[2];
        const drFatimaUserId = userIds[3];
        const drKamranUserId = userIds[4];
        const tech1UserId = userIds[5];
        const tech2UserId = userIds[6];

        const seedPatientsData = [
          { user_id: userIds[7], first_name: 'Ali', last_name: 'Khan', date_of_birth: '1990-05-14', gender: 'Male', phone: '0311-0000001', email: 'ali.khan@example.com', address: 'Gulshan-e-Iqbal, Karachi', registered_at: isoMonthDate(4, 10) },
          { user_id: userIds[8], first_name: 'Ayesha', last_name: 'Noor', date_of_birth: '1985-11-02', gender: 'Female', phone: '0311-0000002', email: 'ayesha.noor@example.com', address: 'North Nazimabad, Karachi', registered_at: isoMonthDate(3, 12) },
          { user_id: userIds[9], first_name: 'Ali', last_name: 'Hassan', date_of_birth: '2001-03-21', gender: 'Male', phone: '0311-0000003', email: null, address: 'Korangi, Karachi', registered_at: isoMonthDate(2, 8) },
          { user_id: userIds[10], first_name: 'Zainab', last_name: 'Fatima', date_of_birth: '2018-07-09', gender: 'Female', phone: '0311-0000004', email: null, address: 'Saddar, Karachi', registered_at: isoMonthDate(2, 19) },
          { user_id: userIds[11], first_name: 'Bilal', last_name: 'Ahmed', date_of_birth: '1978-01-30', gender: 'Male', phone: '0311-0000005', email: 'bilal.a@example.com', address: 'DHA Phase 5, Karachi', registered_at: isoMonthDate(1, 5) },
          { user_id: userIds[12], first_name: 'Maryam', last_name: 'Sheikh', date_of_birth: '1995-09-17', gender: 'Female', phone: '0311-0000006', email: null, address: 'Malir, Karachi', registered_at: isoMonthDate(0, 2) },
          { user_id: null, first_name: 'Usman', last_name: 'Tariq', date_of_birth: '1988-02-11', gender: 'Male', phone: '0312-4411223', email: 'usman.t@example.com', address: 'Clifton Block 4, Karachi', registered_at: isoMonthDate(1, 18) },
          { user_id: null, first_name: 'Sadia', last_name: 'Imran', date_of_birth: '1993-08-25', gender: 'Female', phone: '0333-8877661', email: 'sadia.imran@example.com', address: 'PECHS Block 6, Karachi', registered_at: isoMonthDate(0, 4) },
        ];

        const insertedPatients = await tx
          .insert(patients)
          .values(seedPatientsData)
          .returning({ id: patients.patient_id });
        const patientIds = insertedPatients.map((r) => r.id);

        const seedPhysiciansData = [
          { user_id: drAhmedUserId, full_name: 'Dr. Ahmed Raza', specialization: 'General Physician', phone: '0300-1111111', consultation_fee: 1500, is_active: true },
          { user_id: drFatimaUserId, full_name: 'Dr. Fatima Siddiqui', specialization: 'Internal Medicine', phone: '0300-2222222', consultation_fee: 2000, is_active: true },
          { user_id: drKamranUserId, full_name: 'Dr. Kamran Ali', specialization: 'Pediatrics', phone: '0300-3333333', consultation_fee: 1800, is_active: true },
        ];

        const insertedPhysicians = await tx
          .insert(physicians)
          .values(seedPhysiciansData)
          .returning({ id: physicians.physician_id });
        const physicianIds = insertedPhysicians.map((r) => r.id);
        const [doc1Id, doc2Id, doc3Id] = physicianIds;

        await tx.insert(physicianAvailability).values([
          { physician_id: doc1Id, day_of_week: 1, start_time: '09:00', end_time: '13:00' },
          { physician_id: doc1Id, day_of_week: 3, start_time: '09:00', end_time: '13:00' },
          { physician_id: doc1Id, day_of_week: 5, start_time: '09:00', end_time: '13:00' },
          { physician_id: doc2Id, day_of_week: 2, start_time: '14:00', end_time: '18:00' },
          { physician_id: doc2Id, day_of_week: 4, start_time: '14:00', end_time: '18:00' },
          { physician_id: doc3Id, day_of_week: 1, start_time: '10:00', end_time: '14:00' },
          { physician_id: doc3Id, day_of_week: 6, start_time: '10:00', end_time: '14:00' },
        ]);

        const seedTestsData = [
          { test_name: 'Complete Blood Count (CBC)', sample_type: 'Blood', unit: 'g/dL', reference_range: 'Hb 12-17', price: 800, turnaround_hrs: 6 },
          { test_name: 'Blood Glucose (Fasting)', sample_type: 'Blood', unit: 'mg/dL', reference_range: '70-100', price: 300, turnaround_hrs: 4 },
          { test_name: 'Lipid Profile', sample_type: 'Blood', unit: 'mg/dL', reference_range: 'Chol < 200', price: 1500, turnaround_hrs: 24 },
          { test_name: 'Urine Routine Exam', sample_type: 'Urine', unit: null, reference_range: 'Normal', price: 400, turnaround_hrs: 4 },
          { test_name: 'Liver Function Test (LFT)', sample_type: 'Blood', unit: 'U/L', reference_range: 'ALT 7-56', price: 1200, turnaround_hrs: 24 },
        ];

        const insertedTests = await tx
          .insert(testTypes)
          .values(seedTestsData)
          .returning({ id: testTypes.test_type_id });
        const testTypeIds = insertedTests.map((r) => r.id);
        const [ttCbcId, ttGlucoseId, ttLipidId, ttUrineId, ttLftId] = testTypeIds;
        const [p1, p2, p3, p4, p5, p6, p7, p8] = patientIds;

        const seedApptsData = [
          { patient_id: p1, physician_id: doc1Id, booked_by: recepUserId, appointment_date: isoMonthDate(4, 14), start_time: '09:00', status: 'Completed', reason: 'Fatigue and dizziness', diagnosis: 'Suspected anemia; blood work requested.', booking_source: 'Call', created_at: isoMonthDate(4, 13) },
          { patient_id: p3, physician_id: doc1Id, booked_by: recepUserId, appointment_date: isoMonthDate(3, 18), start_time: '09:30', status: 'Completed', reason: 'Fever for 3 days', diagnosis: 'Viral fever; infection screen requested.', booking_source: 'Walk-in', created_at: isoMonthDate(3, 18) },
          { patient_id: p2, physician_id: doc2Id, booked_by: recepUserId, appointment_date: isoMonthDate(2, 11), start_time: '14:00', status: 'Completed', reason: 'Routine checkup', diagnosis: 'Monitoring cholesterol and sugar.', booking_source: 'Call', created_at: isoMonthDate(2, 10) },
          { patient_id: p4, physician_id: doc3Id, booked_by: recepUserId, appointment_date: isoMonthDate(1, 16), start_time: '10:00', status: 'Completed', reason: 'Burning urination', diagnosis: 'Suspected UTI.', booking_source: 'Walk-in', created_at: isoMonthDate(1, 16) },
          { patient_id: p7, physician_id: doc2Id, booked_by: recepUserId, appointment_date: fiveDaysAgo, start_time: '14:30', status: 'Completed', reason: 'Annual metabolic panel', diagnosis: 'Elevated triglycerides; dietary counseling.', booking_source: 'Call', created_at: fiveDaysAgo },
          { patient_id: p8, physician_id: doc1Id, booked_by: recepUserId, appointment_date: fourDaysAgo, start_time: '10:00', status: 'Completed', reason: 'Persistent migraine', diagnosis: 'Tension headache; CBC ordered.', booking_source: 'Walk-in', created_at: fourDaysAgo },
          { patient_id: p5, physician_id: doc2Id, booked_by: recepUserId, appointment_date: threeDaysAgo, start_time: '15:00', status: 'Completed', reason: 'Follow-up liver check', diagnosis: 'Mild fatty liver markers.', booking_source: 'Call', created_at: threeDaysAgo },
          { patient_id: p2, physician_id: doc1Id, booked_by: recepUserId, appointment_date: twoDaysAgo, start_time: '11:00', status: 'Completed', reason: 'Thyroid & glucose review', diagnosis: 'Glucose stable; continue lifestyle changes.', booking_source: 'Online', created_at: twoDaysAgo },
          { patient_id: p1, physician_id: doc1Id, booked_by: recepUserId, appointment_date: yesterday, start_time: '09:30', status: 'Completed', reason: 'Hemoglobin follow-up', diagnosis: 'Responding well to iron supplements.', booking_source: 'Call', created_at: yesterday },
          { patient_id: p5, physician_id: doc2Id, booked_by: recepUserId, appointment_date: today, start_time: '14:30', status: 'Checked-In', reason: 'Follow-up consultation', diagnosis: null, booking_source: 'Walk-in', created_at: today },
          { patient_id: p6, physician_id: doc1Id, booked_by: recepUserId, appointment_date: today, start_time: '09:00', status: 'Scheduled', reason: 'Recurring headache', diagnosis: null, booking_source: 'Call', created_at: today },
          { patient_id: p1, physician_id: doc1Id, booked_by: recepUserId, appointment_date: tomorrow, start_time: '09:00', status: 'Scheduled', reason: 'Review of reports', diagnosis: null, booking_source: 'Online', created_at: today },
        ];

        const insertedAppts = await tx
          .insert(appointments)
          .values(seedApptsData)
          .returning({ id: appointments.appointment_id });
        const apptIds = insertedAppts.map((r) => r.id);

        const seedOrdersData = [
          { order_ref: 'ORD-000001', appointment_id: apptIds[0], physician_id: doc1Id, test_type_id: ttCbcId, ordered_at: isoMonthDate(4, 14), status: 'Completed', clinical_note: 'Check hemoglobin' },
          { order_ref: 'ORD-000002', appointment_id: apptIds[0], physician_id: doc1Id, test_type_id: ttGlucoseId, ordered_at: isoMonthDate(4, 14), status: 'Completed', clinical_note: 'Fasting glucose' },
          { order_ref: 'ORD-000003', appointment_id: apptIds[1], physician_id: doc1Id, test_type_id: ttCbcId, ordered_at: isoMonthDate(3, 18), status: 'In Progress', clinical_note: 'Infection screen' },
          { order_ref: 'ORD-000004', appointment_id: apptIds[2], physician_id: doc2Id, test_type_id: ttLipidId, ordered_at: isoMonthDate(2, 11), status: 'Completed', clinical_note: 'Annual lipid check' },
          { order_ref: 'ORD-000005', appointment_id: apptIds[2], physician_id: doc2Id, test_type_id: ttGlucoseId, ordered_at: isoMonthDate(2, 11), status: 'In Progress', clinical_note: 'Fasting glucose' },
          { order_ref: 'ORD-000006', appointment_id: apptIds[3], physician_id: doc3Id, test_type_id: ttUrineId, ordered_at: isoMonthDate(1, 16), status: 'Completed', clinical_note: 'Rule out UTI' },
          { order_ref: 'ORD-000007', appointment_id: apptIds[4], physician_id: doc2Id, test_type_id: ttLipidId, ordered_at: fiveDaysAgo, status: 'Completed', clinical_note: 'Lipid follow-up' },
          { order_ref: 'ORD-000008', appointment_id: apptIds[5], physician_id: doc1Id, test_type_id: ttCbcId, ordered_at: fourDaysAgo, status: 'Sample Collected', clinical_note: 'Baseline CBC' },
          { order_ref: 'ORD-000009', appointment_id: apptIds[6], physician_id: doc2Id, test_type_id: ttLftId, ordered_at: threeDaysAgo, status: 'Completed', clinical_note: 'Hepatic panel' },
          { order_ref: 'ORD-000010', appointment_id: apptIds[9], physician_id: doc2Id, test_type_id: ttLftId, ordered_at: today, status: 'Ordered', clinical_note: 'Repeat ALT check' },
        ];

        const insertedOrders = await tx
          .insert(testOrders)
          .values(seedOrdersData)
          .returning({ id: testOrders.order_id });
        const orderIds = insertedOrders.map((r) => r.id);

        await tx.insert(samples).values([
          { barcode: 'SMP-000001', order_id: orderIds[0], collected_by: tech1UserId, collected_at: `${isoMonthDate(4, 14)} 09:45`, status: 'Completed', remarks: null },
          { barcode: 'SMP-000002', order_id: orderIds[1], collected_by: tech1UserId, collected_at: `${isoMonthDate(4, 14)} 09:45`, status: 'Completed', remarks: null },
          { barcode: 'SMP-000003', order_id: orderIds[2], collected_by: tech1UserId, collected_at: `${isoMonthDate(3, 18)} 10:15`, status: 'In Progress', remarks: null },
          { barcode: 'SMP-000004', order_id: orderIds[3], collected_by: tech2UserId, collected_at: `${isoMonthDate(2, 11)} 14:30`, status: 'Completed', remarks: null },
          { barcode: 'SMP-000005', order_id: orderIds[4], collected_by: tech1UserId, collected_at: `${isoMonthDate(2, 11)} 14:35`, status: 'In Progress', remarks: null },
          { barcode: 'SMP-000006', order_id: orderIds[5], collected_by: tech2UserId, collected_at: `${isoMonthDate(1, 16)} 10:30`, status: 'Completed', remarks: null },
          { barcode: 'SMP-000007', order_id: orderIds[6], collected_by: tech2UserId, collected_at: `${fiveDaysAgo} 15:05`, status: 'Completed', remarks: null },
          { barcode: 'SMP-000008', order_id: orderIds[7], collected_by: tech1UserId, collected_at: `${fourDaysAgo} 10:40`, status: 'Collected', remarks: null },
          { barcode: 'SMP-000009', order_id: orderIds[8], collected_by: tech2UserId, collected_at: `${threeDaysAgo} 15:20`, status: 'Completed', remarks: null },
          { barcode: 'SMP-000010', order_id: orderIds[9], collected_by: null, collected_at: null, status: 'Pending Collection', remarks: null },
        ]);

        await tx.insert(labResults).values([
          { order_id: orderIds[0], result_value: '9.8', flag: 'Low', remarks: 'Mild anemia', entered_by: tech1UserId, entered_at: `${isoMonthDate(4, 14)} 15:20` },
          { order_id: orderIds[1], result_value: '92', flag: 'Normal', remarks: null, entered_by: tech1UserId, entered_at: `${isoMonthDate(4, 14)} 14:05` },
          { order_id: orderIds[3], result_value: '245', flag: 'High', remarks: 'Total cholesterol elevated', entered_by: tech2UserId, entered_at: `${isoMonthDate(2, 12)} 11:10` },
          { order_id: orderIds[5], result_value: 'Pus cells 12-15/HPF', flag: 'Abnormal', remarks: 'Suggests infection', entered_by: tech2UserId, entered_at: `${isoMonthDate(1, 16)} 13:50` },
          { order_id: orderIds[6], result_value: '215', flag: 'High', remarks: 'Borderline improvement', entered_by: tech2UserId, entered_at: `${fiveDaysAgo} 18:10` },
          { order_id: orderIds[8], result_value: '64', flag: 'High', remarks: 'ALT mildly elevated', entered_by: tech2UserId, entered_at: `${threeDaysAgo} 18:45` },
        ]);
      });
    } catch (error) {
      seedPromise = null;
      if (error instanceof HttpError) throw error;
      console.error('Postgres initialization/seed failed:', error);
      throw new Error('Database initialization failed. Please try again later.', { cause: error });
    }
  })();

  return seedPromise;
}

export async function ensureDemoAccountPasswords(db = requireConfiguredDb()): Promise<void> {
  const existingClinicAdmin = await db
    .select()
    .from(users)
    .where(eq(users.username, 'clinic_admin'))
    .limit(1);
  if (existingClinicAdmin[0]) {
    const hasAdmin = await db
      .select({ id: users.user_id })
      .from(users)
      .where(eq(users.username, 'admin'))
      .limit(1);
    if (hasAdmin.length === 0) {
      await db
        .update(users)
        .set({ username: 'admin', password_hash: hashPassword('admin123') })
        .where(eq(users.user_id, existingClinicAdmin[0].user_id));
    }
  }

  const demoPasswords: Record<string, string> = {
    admin: 'admin123',
    recep1: 'recep123',
    'dr.ahmed': 'doc123',
    'dr.fatima': 'doc123',
    'dr.kamran': 'doc123',
    tech1: 'tech123',
    tech2: 'tech123',
    pat_1: 'pat123',
    pat_2: 'pat123',
    pat_3: 'pat123',
    pat_4: 'pat123',
    pat_5: 'pat123',
    pat_6: 'pat123',
  };

  const seededRows = await db
    .select()
    .from(users)
    .where(inArray(users.username, Object.keys(demoPasswords)));

  for (const row of seededRows) {
    const targetPassword = demoPasswords[row.username];
    if (targetPassword && !verifyPassword(targetPassword, row.password_hash)) {
      await db
        .update(users)
        .set({ password_hash: hashPassword(targetPassword) })
        .where(eq(users.user_id, row.user_id));
    }
  }
}

export async function getUserById(userId: number): Promise<UserAccount | null> {
  try {
    const db = requireConfiguredDb();
    const rows = await db.select().from(users).where(eq(users.user_id, userId)).limit(1);
    return rows[0] ? toSafeUser(rows[0]) : null;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('getUserById failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function loginWithCredentialsDb(input: {
  identifier: string;
  password: string;
  portalType: 'staff' | 'patient';
}): Promise<UserAccount> {
  try {
    const db = requireConfiguredDb();
    await ensureSeedData();

    const identifierRaw = input.identifier.trim();
    const password = input.password;
    if (!identifierRaw || !password) {
      throw new HttpError(400, 'Please enter both your ID/username and password.');
    }

    const identifierLower = identifierRaw.toLowerCase();
    const lookupUsername = identifierLower === 'clinic_admin' ? 'admin' : identifierLower;

    let userRow: typeof users.$inferSelect | undefined;

    // 1. Match by username or email
    const byUsernameOrEmail = await db
      .select()
      .from(users)
      .where(sql`LOWER(${users.username}) = ${lookupUsername} OR LOWER(${users.email}) = ${lookupUsername}`)
      .limit(1);
    userRow = byUsernameOrEmail[0];

    // 2. For patient login, also allow numeric Patient ID (e.g., "1", "2", ... or "#1")
    if (!userRow && input.portalType === 'patient') {
      const numericId = Number(identifierRaw.replace(/^#/, ''));
      if (Number.isInteger(numericId) && numericId > 0) {
        const patRows = await db
          .select()
          .from(patients)
          .where(eq(patients.patient_id, numericId))
          .limit(1);
        if (patRows[0]?.user_id) {
          const linked = await db
            .select()
            .from(users)
            .where(eq(users.user_id, patRows[0].user_id))
            .limit(1);
          userRow = linked[0];
        }
      }
    }

    if (!userRow || !verifyPassword(password, userRow.password_hash)) {
      throw new HttpError(401, 'Invalid username / ID or password.');
    }

    if (!userRow.is_active) {
      throw new HttpError(403, 'This account has been deactivated by a clinic administrator.');
    }

    if (input.portalType === 'staff' && userRow.role === 'Patient') {
      throw new HttpError(403, 'Patient accounts must sign in through the Patient Portal.');
    }
    if (input.portalType === 'patient' && userRow.role !== 'Patient') {
      throw new HttpError(403, 'Staff accounts must sign in through Staff Login.');
    }

    return toSafeUser(userRow);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('loginWithCredentialsDb failed:', error);
    throw new Error('Sign in failed. Please try again later.', { cause: error });
  }
}

export async function registerPatientPublicDb(input: {
  first_name: string;
  last_name: string;
  date_of_birth: string;
  gender: Gender;
  phone: string;
  email?: string;
  address?: string;
  password: string;
}) {
  try {
    const db = requireConfiguredDb();
    await ensureSeedData();

    const first = input.first_name.trim();
    const last = input.last_name.trim();
    const phone = input.phone.trim();
    const cleanEmail = input.email?.trim().toLowerCase() || null;
    const password = input.password;

    if (!first || !last || !input.date_of_birth || !phone) {
      throw new HttpError(400, 'First name, last name, date of birth, and phone are required.');
    }
    if (!password || password.length < 6) {
      throw new HttpError(400, 'Password must be at least 6 characters.');
    }

    if (cleanEmail) {
      const existingEmail = await db
        .select({ id: users.user_id })
        .from(users)
        .where(sql`LOWER(${users.email}) = ${cleanEmail}`)
        .limit(1);
      if (existingEmail.length > 0) {
        throw new HttpError(409, 'An account with this email address already exists.');
      }
    }

    const today = new Date().toISOString().slice(0, 10);
    return await db.transaction(async (tx) => {
      const tempUsername = `pat_tmp_${crypto.randomBytes(4).toString('hex')}`;
      const [insertedUser] = await tx
        .insert(users)
        .values({
          username: tempUsername,
          email: cleanEmail,
          password_hash: hashPassword(password),
          full_name: `${first} ${last}`,
          role: 'Patient',
          is_active: true,
          created_at: today,
        })
        .returning();

      const [createdPatient] = await tx
        .insert(patients)
        .values({
          user_id: insertedUser.user_id,
          first_name: first,
          last_name: last,
          date_of_birth: input.date_of_birth,
          gender: input.gender,
          phone,
          email: cleanEmail,
          address: input.address?.trim() || null,
          registered_at: today,
        })
        .returning();

      const finalUsername = `pat_${createdPatient.patient_id}`;
      const [finalUser] = await tx
        .update(users)
        .set({ username: finalUsername })
        .where(eq(users.user_id, insertedUser.user_id))
        .returning();

      return {
        user: toSafeUser(finalUser),
        patient: createdPatient,
      };
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('registerPatientPublicDb failed:', error);
    throw new Error('Unable to complete patient registration. Please try again later.', { cause: error });
  }
}

export async function getUserByUid(uid: string): Promise<UserAccount | null> {
  try {
    const db = requireConfiguredDb();
    const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return rows[0] ? toSafeUser(rows[0]) : null;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('getUserByUid failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

async function ensurePatientProfileForUser(
  userRow: typeof users.$inferSelect,
  email: string
): Promise<void> {
  const db = requireConfiguredDb();
  const existing = await db
    .select()
    .from(patients)
    .where(eq(patients.user_id, userRow.user_id))
    .limit(1);
  if (existing.length > 0) return;

  const parts = userRow.full_name.trim().split(/\s+/);
  const firstName = parts[0] || 'Patient';
  const lastName = parts.slice(1).join(' ') || 'User';
  const today = new Date().toISOString().slice(0, 10);

  await db.insert(patients).values({
    user_id: userRow.user_id,
    first_name: firstName,
    last_name: lastName,
    date_of_birth: '1995-01-01',
    gender: 'Other',
    phone: 'Pending',
    email,
    address: null,
    registered_at: today,
  });
}

export async function syncFirebaseUser(params: {
  uid: string;
  email: string;
  displayName?: string;
  portalType?: 'staff' | 'patient';
}): Promise<UserAccount> {
  try {
    const db = requireConfiguredDb();
    await ensureSeedData();
    const emailLower = params.email.trim().toLowerCase();
    const fullName = params.displayName?.trim() || emailLower.split('@')[0] || 'MediTrace User';
    const today = new Date().toISOString().slice(0, 10);

    // 1. Existing user with this Firebase UID
    const byUid = await db.select().from(users).where(eq(users.uid, params.uid)).limit(1);
    if (byUid[0]) {
      await db
        .update(users)
        .set({ email: emailLower })
        .where(eq(users.uid, params.uid));

      const [updated] = await db.select().from(users).where(eq(users.uid, params.uid)).limit(1);
      if (!updated.is_active) {
        throw new HttpError(403, 'This account has been deactivated by a clinic administrator.');
      }
      if (updated.role === 'Patient') {
        await ensurePatientProfileForUser(updated, emailLower);
      }
      return toSafeUser(updated);
    }

    // 2. Match pre-provisioned account by email
    const byEmail = await db
      .select()
      .from(users)
      .where(sql`LOWER(${users.email}) = ${emailLower}`)
      .limit(1);

    if (byEmail[0]) {
      if (!byEmail[0].is_active) {
        throw new HttpError(403, 'This account has been deactivated by a clinic administrator.');
      }
      await db
        .update(users)
        .set({ uid: params.uid, email: emailLower })
        .where(eq(users.user_id, byEmail[0].user_id));

      const [linked] = await db
        .select()
        .from(users)
        .where(eq(users.user_id, byEmail[0].user_id))
        .limit(1);

      if (linked.role === 'Patient') {
        await ensurePatientProfileForUser(linked, emailLower);
      }
      return toSafeUser(linked);
    }

    // 3. New user registration
    const portal = params.portalType ?? 'patient';
    if (portal === 'staff') {
      const existingClaimedAdmin = await db
        .select({ id: users.user_id })
        .from(users)
        .where(and(eq(users.role, 'Administrator'), isNotNull(users.uid)))
        .limit(1);

      const isOwner = emailLower === OWNER_ADMIN_EMAIL || existingClaimedAdmin.length === 0;
      if (!isOwner) {
        throw new HttpError(
          403,
          'Your Google account is not registered as clinic staff. Ask an Administrator to add your email in Staff Management, or sign in via the Patient Portal.'
        );
      }

      const usernameCandidate = `admin_${params.uid.slice(0, 8)}`;
      const [adminRow] = await db
        .insert(users)
        .values({
          uid: params.uid,
          email: emailLower,
          username: usernameCandidate,
          password_hash: hashPassword(crypto.randomBytes(24).toString('hex')),
          full_name: fullName,
          role: 'Administrator',
          is_active: true,
          created_at: today,
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: { email: emailLower, full_name: fullName },
        })
        .returning();

      return toSafeUser(adminRow);
    }

    const usernameCandidate = `pat_${params.uid.slice(0, 8)}`;
    const [patientUserRow] = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: emailLower,
        username: usernameCandidate,
        password_hash: hashPassword(crypto.randomBytes(24).toString('hex')),
        full_name: fullName,
        role: 'Patient',
        is_active: true,
        created_at: today,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: emailLower },
      })
      .returning();

    await ensurePatientProfileForUser(patientUserRow, emailLower);
    return toSafeUser(patientUserRow);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('syncFirebaseUser failed:', error);
    throw new Error('Authentication sync failed. Please try again later.', { cause: error });
  }
}

export async function getDatabaseSnapshotForUser(user: UserAccount): Promise<MediTraceDatabase> {
  try {
    const db = requireConfiguredDb();
    await ensureSeedData();
    const [allPhysicians, allAvailability, allTestTypes] = await Promise.all([
      db.select().from(physicians).orderBy(physicians.physician_id),
      db.select().from(physicianAvailability).orderBy(physicianAvailability.availability_id),
      db.select().from(testTypes).orderBy(testTypes.test_type_id),
    ]);

    if (user.role === 'Patient') {
      const myPatients = await db
        .select()
        .from(patients)
        .where(eq(patients.user_id, user.user_id))
        .orderBy(patients.patient_id);

      const myPatientIds = myPatients.map((p) => p.patient_id);
      const myAppointments =
        myPatientIds.length > 0
          ? await db
              .select()
              .from(appointments)
              .where(inArray(appointments.patient_id, myPatientIds))
              .orderBy(desc(appointments.appointment_id))
          : [];

      const myApptIds = myAppointments.map((a) => a.appointment_id);
      const myOrders =
        myApptIds.length > 0
          ? await db
              .select()
              .from(testOrders)
              .where(inArray(testOrders.appointment_id, myApptIds))
              .orderBy(desc(testOrders.order_id))
          : [];

      const myOrderIds = myOrders.map((o) => o.order_id);
      const [mySamples, myResults] =
        myOrderIds.length > 0
          ? await Promise.all([
              db.select().from(samples).where(inArray(samples.order_id, myOrderIds)),
              db.select().from(labResults).where(inArray(labResults.order_id, myOrderIds)),
            ])
          : [[], []];

      return {
        users: [user],
        patients: myPatients.map((p) => ({ ...p, gender: p.gender as Gender })),
        physicians: allPhysicians.map((d) => ({ ...d, is_active: Boolean(d.is_active) })),
        availability: allAvailability,
        appointments: myAppointments.map((a) => ({
          ...a,
          status: a.status as AppointmentStatus,
          booking_source: a.booking_source as BookingSource,
        })),
        testTypes: allTestTypes.map((t) => ({
          ...t,
          sample_type: t.sample_type as MediTraceDatabase['testTypes'][number]['sample_type'],
        })),
        orders: myOrders.map((o) => ({
          ...o,
          status: o.status as MediTraceDatabase['orders'][number]['status'],
        })),
        samples: mySamples.map((s) => ({ ...s, status: s.status as SampleStatus })),
        results: myResults.map((r) => ({ ...r, flag: r.flag as ResultFlag })),
        counters: {
          user: user.user_id,
          patient: myPatients.length,
          physician: allPhysicians.length,
          appointment: myAppointments.length,
          order: myOrders.length,
          sample: mySamples.length,
          result: myResults.length,
        },
      };
    }

    const [allUsers, allPatients, allAppointments, allOrders, allSamples, allResults] =
      await Promise.all([
        db.select().from(users).orderBy(users.user_id),
        db.select().from(patients).orderBy(patients.patient_id),
        db.select().from(appointments).orderBy(desc(appointments.appointment_id)),
        db.select().from(testOrders).orderBy(desc(testOrders.order_id)),
        db.select().from(samples).orderBy(desc(samples.sample_id)),
        db.select().from(labResults).orderBy(desc(labResults.result_id)),
      ]);

    return {
      users: allUsers.map(toSafeUser),
      patients: allPatients.map((p) => ({ ...p, gender: p.gender as Gender })),
      physicians: allPhysicians.map((d) => ({ ...d, is_active: Boolean(d.is_active) })),
      availability: allAvailability,
      appointments: allAppointments.map((a) => ({
        ...a,
        status: a.status as AppointmentStatus,
        booking_source: a.booking_source as BookingSource,
      })),
      testTypes: allTestTypes.map((t) => ({
        ...t,
        sample_type: t.sample_type as MediTraceDatabase['testTypes'][number]['sample_type'],
      })),
      orders: allOrders.map((o) => ({
        ...o,
        status: o.status as MediTraceDatabase['orders'][number]['status'],
      })),
      samples: allSamples.map((s) => ({ ...s, status: s.status as SampleStatus })),
      results: allResults.map((r) => ({ ...r, flag: r.flag as ResultFlag })),
      counters: {
        user: allUsers.length,
        patient: allPatients.length,
        physician: allPhysicians.length,
        appointment: allAppointments.length,
        order: allOrders.length,
        sample: allSamples.length,
        result: allResults.length,
      },
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('getDatabaseSnapshotForUser failed:', error);
    throw new Error('Failed to load clinic records. Please try again later.', { cause: error });
  }
}

export async function createPatientRecordDb(
  input: {
    first_name: string;
    last_name: string;
    date_of_birth: string;
    gender: Gender;
    phone: string;
    email?: string;
    address?: string;
  },
  actor: UserAccount
) {
  try {
    const db = requireConfiguredDb();
    const today = new Date().toISOString().slice(0, 10);
    const first = input.first_name.trim();
    const last = input.last_name.trim();
    const phone = input.phone.trim();
    if (!first || !last || !input.date_of_birth || !phone) {
      throw new HttpError(400, 'First name, last name, date of birth, and phone are required.');
    }

    return await db.transaction(async (tx) => {
      if (actor.role === 'Patient') {
        const existingPat = await tx
          .select()
          .from(patients)
          .where(eq(patients.user_id, actor.user_id))
          .limit(1);

        if (existingPat[0]) {
          await tx
            .update(patients)
            .set({
              first_name: first,
              last_name: last,
              date_of_birth: input.date_of_birth,
              gender: input.gender,
              phone,
              email: input.email?.trim() || existingPat[0].email,
              address: input.address?.trim() || null,
            })
            .where(eq(patients.patient_id, existingPat[0].patient_id));
          const [updated] = await tx
            .select()
            .from(patients)
            .where(eq(patients.patient_id, existingPat[0].patient_id))
            .limit(1);
          return { patient: updated };
        }

        const [created] = await tx
          .insert(patients)
          .values({
            user_id: actor.user_id,
            first_name: first,
            last_name: last,
            date_of_birth: input.date_of_birth,
            gender: input.gender,
            phone,
            email: input.email?.trim() || actor.email || null,
            address: input.address?.trim() || null,
            registered_at: today,
          })
          .returning();
        return { patient: created };
      }

      const tempUsername = `pat_${crypto.randomBytes(4).toString('hex')}`;
      const [userRes] = await tx
        .insert(users)
        .values({
          username: tempUsername,
          email: input.email?.trim() || null,
          password_hash: hashPassword(crypto.randomBytes(12).toString('hex')),
          full_name: `${first} ${last}`,
          role: 'Patient',
          is_active: true,
          created_at: today,
        })
        .returning({ user_id: users.user_id });

      const [newPatient] = await tx
        .insert(patients)
        .values({
          user_id: userRes.user_id,
          first_name: first,
          last_name: last,
          date_of_birth: input.date_of_birth,
          gender: input.gender,
          phone,
          email: input.email?.trim() || null,
          address: input.address?.trim() || null,
          registered_at: today,
        })
        .returning();
      return { patient: newPatient };
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('createPatientRecordDb failed:', error);
    throw new Error('Unable to register patient. Please try again later.', { cause: error });
  }
}

export async function bookAppointmentDb(
  input: {
    patient_id: number;
    physician_id: number;
    appointment_date: string;
    start_time: string;
    reason?: string;
    booking_source: BookingSource;
    initialStatus?: AppointmentStatus;
  },
  actor: UserAccount
) {
  try {
    const db = requireConfiguredDb();
    if (actor.role === 'Patient') {
      const owned = await db
        .select()
        .from(patients)
        .where(and(eq(patients.patient_id, input.patient_id), eq(patients.user_id, actor.user_id)))
        .limit(1);
      if (!owned[0]) {
        throw new HttpError(403, 'You can only book appointments for your own patient profile.');
      }
    }

    const conflict = await db
      .select({ id: appointments.appointment_id })
      .from(appointments)
      .where(
        and(
          eq(appointments.physician_id, input.physician_id),
          eq(appointments.appointment_date, input.appointment_date),
          eq(appointments.start_time, input.start_time),
          ne(appointments.status, 'Cancelled')
        )
      )
      .limit(1);

    if (conflict.length > 0) {
      throw new HttpError(409, 'This physician is already booked for that date and time slot.');
    }

    const today = new Date().toISOString().slice(0, 10);
    const [created] = await db
      .insert(appointments)
      .values({
        patient_id: input.patient_id,
        physician_id: input.physician_id,
        booked_by: actor.user_id,
        appointment_date: input.appointment_date,
        start_time: input.start_time,
        status: input.initialStatus ?? (input.booking_source === 'Walk-in' ? 'Checked-In' : 'Scheduled'),
        reason: input.reason?.trim() || null,
        diagnosis: null,
        booking_source: input.booking_source,
        created_at: today,
      })
      .returning();
    return created;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('bookAppointmentDb failed:', error);
    throw new Error('Unable to book appointment. Please try again later.', { cause: error });
  }
}

export async function updateAppointmentDb(
  appointmentId: number,
  updates: {
    status?: AppointmentStatus;
    appointment_date?: string;
    start_time?: string;
    physician_id?: number;
    reason?: string | null;
    diagnosis?: string | null;
  },
  actor: UserAccount
) {
  try {
    const db = requireConfiguredDb();
    const existingRows = await db
      .select()
      .from(appointments)
      .where(eq(appointments.appointment_id, appointmentId))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) throw new HttpError(404, 'Appointment not found.');

    if (actor.role === 'Patient') {
      const owned = await db
        .select()
        .from(patients)
        .where(and(eq(patients.patient_id, existing.patient_id), eq(patients.user_id, actor.user_id)))
        .limit(1);
      if (!owned[0] || updates.status !== 'Cancelled') {
        throw new HttpError(403, 'Patients can only cancel their own appointments.');
      }
      await db
        .update(appointments)
        .set({ status: 'Cancelled' })
        .where(eq(appointments.appointment_id, appointmentId));
      const [cancelled] = await db
        .select()
        .from(appointments)
        .where(eq(appointments.appointment_id, appointmentId))
        .limit(1);
      return cancelled;
    }

    const patch: Partial<typeof appointments.$inferInsert> = {};
    if (updates.status) patch.status = updates.status;
    if (actor.role === 'Administrator' || actor.role === 'Receptionist') {
      if (updates.appointment_date) patch.appointment_date = updates.appointment_date;
      if (updates.start_time) patch.start_time = updates.start_time;
      if (updates.physician_id) patch.physician_id = updates.physician_id;
      if (updates.reason !== undefined) patch.reason = updates.reason?.trim() || null;
    }
    if (actor.role === 'Administrator' || actor.role === 'Physician') {
      if (updates.diagnosis !== undefined) patch.diagnosis = updates.diagnosis?.trim() || null;
    }

    if (Object.keys(patch).length > 0) {
      await db
        .update(appointments)
        .set(patch)
        .where(eq(appointments.appointment_id, appointmentId));
    }
    const [updated] = await db
      .select()
      .from(appointments)
      .where(eq(appointments.appointment_id, appointmentId))
      .limit(1);
    return updated;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('updateAppointmentDb failed:', error);
    throw new Error('Unable to update appointment. Please try again later.', { cause: error });
  }
}

export async function createTestOrderDb(input: {
  appointment_id: number;
  test_type_id: number;
  clinical_note?: string;
}) {
  try {
    const db = requireConfiguredDb();
    return await db.transaction(async (tx) => {
      const apptRows = await tx
        .select()
        .from(appointments)
        .where(eq(appointments.appointment_id, input.appointment_id))
        .limit(1);
      const appt = apptRows[0];
      if (!appt) throw new HttpError(404, 'Selected visit does not exist.');

      const dup = await tx
        .select({ id: testOrders.order_id })
        .from(testOrders)
        .where(
          and(
            eq(testOrders.appointment_id, input.appointment_id),
            eq(testOrders.test_type_id, input.test_type_id)
          )
        )
        .limit(1);
      if (dup.length > 0) {
        throw new HttpError(409, 'This test is already ordered for this visit.');
      }

      const today = new Date().toISOString().slice(0, 10);
      const tempRef = `ORD-TMP-${crypto.randomBytes(4).toString('hex')}`;
      const [orderRes] = await tx
        .insert(testOrders)
        .values({
          order_ref: tempRef,
          appointment_id: appt.appointment_id,
          physician_id: appt.physician_id,
          test_type_id: input.test_type_id,
          ordered_at: today,
          status: 'Ordered',
          clinical_note: input.clinical_note?.trim() || null,
        })
        .returning({ order_id: testOrders.order_id });
      const orderId = orderRes.order_id;
      const finalOrderRef = padRef('ORD', orderId);
      const [order] = await tx
        .update(testOrders)
        .set({ order_ref: finalOrderRef })
        .where(eq(testOrders.order_id, orderId))
        .returning();

      const tempBarcode = `SMP-TMP-${crypto.randomBytes(4).toString('hex')}`;
      const [sampleRes] = await tx
        .insert(samples)
        .values({
          barcode: tempBarcode,
          order_id: orderId,
          collected_by: null,
          collected_at: null,
          status: 'Pending Collection',
          remarks: null,
        })
        .returning({ sample_id: samples.sample_id });
      const sampleId = sampleRes.sample_id;
      const finalBarcode = padRef('SMP', sampleId);
      const [sample] = await tx
        .update(samples)
        .set({ barcode: finalBarcode })
        .where(eq(samples.sample_id, sampleId))
        .returning();

      return { order, sample };
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('createTestOrderDb failed:', error);
    throw new Error('Unable to create lab test order. Please try again later.', { cause: error });
  }
}

export async function updateSampleStatusDb(
  sampleId: number,
  status: SampleStatus,
  actorUserId: number
) {
  try {
    const db = requireConfiguredDb();
    return await db.transaction(async (tx) => {
      const rows = await tx.select().from(samples).where(eq(samples.sample_id, sampleId)).limit(1);
      const sample = rows[0];
      if (!sample) throw new HttpError(404, 'Sample not found.');
      if (sample.status === 'Completed') {
        throw new HttpError(400, 'A completed sample cannot be changed.');
      }

      const nowStamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
      const orderStatusMap: Record<
        SampleStatus,
        'Ordered' | 'Sample Collected' | 'In Progress' | 'Completed'
      > = {
        'Pending Collection': 'Ordered',
        Collected: 'Sample Collected',
        'In Progress': 'In Progress',
        Completed: 'Completed',
        Rejected: 'Ordered',
      };

      await tx
        .update(samples)
        .set({
          status,
          collected_by: sample.collected_by ?? actorUserId,
          collected_at: status === 'Collected' && !sample.collected_at ? nowStamp : sample.collected_at,
        })
        .where(eq(samples.sample_id, sampleId));

      await tx
        .update(testOrders)
        .set({ status: orderStatusMap[status] })
        .where(eq(testOrders.order_id, sample.order_id));

      const [updatedSample] = await tx
        .select()
        .from(samples)
        .where(eq(samples.sample_id, sampleId))
        .limit(1);
      return updatedSample;
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('updateSampleStatusDb failed:', error);
    throw new Error('Unable to update sample status. Please try again later.', { cause: error });
  }
}

export async function enterLabResultDb(input: {
  order_id: number;
  result_value: string;
  flag: ResultFlag;
  remarks?: string;
  entered_by: number;
}) {
  try {
    const db = requireConfiguredDb();
    return await db.transaction(async (tx) => {
      const sampleRows = await tx
        .select()
        .from(samples)
        .where(eq(samples.order_id, input.order_id))
        .limit(1);
      const sample = sampleRows[0];
      if (!sample || sample.status === 'Pending Collection' || sample.status === 'Rejected') {
        throw new HttpError(400, 'Cannot record a result: the sample has not been collected.');
      }

      const existing = await tx
        .select({ id: labResults.result_id })
        .from(labResults)
        .where(eq(labResults.order_id, input.order_id))
        .limit(1);
      if (existing.length > 0) {
        throw new HttpError(409, 'A result has already been entered for this test order.');
      }

      const nowStamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
      const [result] = await tx
        .insert(labResults)
        .values({
          order_id: input.order_id,
          result_value: input.result_value.trim(),
          flag: input.flag,
          remarks: input.remarks?.trim() || null,
          entered_by: input.entered_by,
          entered_at: nowStamp,
        })
        .returning();

      await tx
        .update(samples)
        .set({ status: 'Completed' })
        .where(eq(samples.order_id, input.order_id));

      await tx
        .update(testOrders)
        .set({ status: 'Completed' })
        .where(eq(testOrders.order_id, input.order_id));

      return result;
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('enterLabResultDb failed:', error);
    throw new Error('Unable to save lab result. Please try again later.', { cause: error });
  }
}

export async function createStaffAccountDb(input: {
  full_name: string;
  username: string;
  email?: string;
  password: string;
  role: StaffRole;
  specialization?: string;
  phone?: string;
}) {
  try {
    const db = requireConfiguredDb();
    const cleanUsername = input.username.trim();
    const cleanEmail = input.email?.trim().toLowerCase() || null;

    const existing = await db
      .select({ id: users.user_id })
      .from(users)
      .where(sql`LOWER(${users.username}) = ${cleanUsername.toLowerCase()}`)
      .limit(1);
    if (existing.length > 0) {
      throw new HttpError(409, 'That username is already taken.');
    }

    if (cleanEmail) {
      const existingEmail = await db
        .select({ id: users.user_id })
        .from(users)
        .where(sql`LOWER(${users.email}) = ${cleanEmail}`)
        .limit(1);
      if (existingEmail.length > 0) {
        throw new HttpError(409, 'That email address is already linked to an account.');
      }
    }

    const today = new Date().toISOString().slice(0, 10);
    return await db.transaction(async (tx) => {
      const [newUser] = await tx
        .insert(users)
        .values({
          username: cleanUsername,
          email: cleanEmail,
          password_hash: hashPassword(input.password),
          full_name: input.full_name.trim(),
          role: input.role,
          is_active: true,
          created_at: today,
        })
        .returning();
      const newUserId = newUser.user_id;

      if (input.role === 'Physician') {
        const [docRes] = await tx
          .insert(physicians)
          .values({
            user_id: newUserId,
            full_name: input.full_name.trim(),
            specialization: input.specialization?.trim() || 'General Medicine',
            phone: input.phone?.trim() || null,
            consultation_fee: 1500,
            is_active: true,
          })
          .returning({ physician_id: physicians.physician_id });
        const newDocId = docRes.physician_id;

        await tx.insert(physicianAvailability).values([
          { physician_id: newDocId, day_of_week: 1, start_time: '09:00', end_time: '13:00' },
          { physician_id: newDocId, day_of_week: 3, start_time: '09:00', end_time: '13:00' },
        ]);
      }

      return toSafeUser(newUser);
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('createStaffAccountDb failed:', error);
    throw new Error('Unable to create staff account. Please try again later.', { cause: error });
  }
}

export async function toggleUserActiveDb(userId: number) {
  try {
    const db = requireConfiguredDb();
    const rows = await db.select().from(users).where(eq(users.user_id, userId)).limit(1);
    if (!rows[0]) throw new HttpError(404, 'User not found.');
    await db
      .update(users)
      .set({ is_active: !rows[0].is_active })
      .where(eq(users.user_id, userId));
    const [updated] = await db.select().from(users).where(eq(users.user_id, userId)).limit(1);
    return toSafeUser(updated);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('toggleUserActiveDb failed:', error);
    throw new Error('Unable to update account status. Please try again later.', { cause: error });
  }
}

export async function togglePhysicianActiveDb(physicianId: number) {
  try {
    const db = requireConfiguredDb();
    const rows = await db
      .select()
      .from(physicians)
      .where(eq(physicians.physician_id, physicianId))
      .limit(1);
    if (!rows[0]) throw new HttpError(404, 'Physician not found.');
    await db
      .update(physicians)
      .set({ is_active: !rows[0].is_active })
      .where(eq(physicians.physician_id, physicianId));
    const [updated] = await db
      .select()
      .from(physicians)
      .where(eq(physicians.physician_id, physicianId))
      .limit(1);
    return { ...updated, is_active: Boolean(updated.is_active) };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('togglePhysicianActiveDb failed:', error);
    throw new Error('Unable to update physician status. Please try again later.', { cause: error });
  }
}
