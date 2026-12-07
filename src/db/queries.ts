import crypto from 'node:crypto';
import { and, desc, eq, ne, sql } from 'drizzle-orm';
import { db } from './index.ts';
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

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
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
    is_active: row.is_active,
    created_at: row.created_at,
  };
}

let seedPromise: Promise<void> | null = null;

export async function ensureSeedData(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    try {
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

        const seedHash = hashPassword(crypto.randomBytes(16).toString('hex'));

        const insertedUsers = await tx
          .insert(users)
          .values([
            { username: 'clinic_admin', email: OWNER_ADMIN_EMAIL, password_hash: seedHash, full_name: 'Clinic Administrator', role: 'Administrator', is_active: true, created_at: isoMonthDate(5, 1) },
            { username: 'recep1', email: null, password_hash: seedHash, full_name: 'Sana Malik', role: 'Receptionist', is_active: true, created_at: isoMonthDate(5, 1) },
            { username: 'dr.ahmed', email: null, password_hash: seedHash, full_name: 'Dr. Ahmed Raza', role: 'Physician', is_active: true, created_at: isoMonthDate(5, 1) },
            { username: 'dr.fatima', email: null, password_hash: seedHash, full_name: 'Dr. Fatima Siddiqui', role: 'Physician', is_active: true, created_at: isoMonthDate(5, 1) },
            { username: 'dr.kamran', email: null, password_hash: seedHash, full_name: 'Dr. Kamran Ali', role: 'Physician', is_active: true, created_at: isoMonthDate(5, 1) },
            { username: 'tech1', email: null, password_hash: seedHash, full_name: 'Imran Qureshi', role: 'LabTechnician', is_active: true, created_at: isoMonthDate(5, 1) },
            { username: 'tech2', email: null, password_hash: seedHash, full_name: 'Hina Baig', role: 'LabTechnician', is_active: true, created_at: isoMonthDate(5, 1) },
            { username: 'pat_1', email: 'ali.khan@example.com', password_hash: seedHash, full_name: 'Ali Khan', role: 'Patient', is_active: true, created_at: isoMonthDate(4, 10) },
            { username: 'pat_2', email: 'ayesha.noor@example.com', password_hash: seedHash, full_name: 'Ayesha Noor', role: 'Patient', is_active: true, created_at: isoMonthDate(3, 12) },
            { username: 'pat_3', email: null, password_hash: seedHash, full_name: 'Ali Hassan', role: 'Patient', is_active: true, created_at: isoMonthDate(2, 8) },
            { username: 'pat_4', email: null, password_hash: seedHash, full_name: 'Zainab Fatima', role: 'Patient', is_active: true, created_at: isoMonthDate(2, 19) },
            { username: 'pat_5', email: 'bilal.a@example.com', password_hash: seedHash, full_name: 'Bilal Ahmed', role: 'Patient', is_active: true, created_at: isoMonthDate(1, 5) },
            { username: 'pat_6', email: null, password_hash: seedHash, full_name: 'Maryam Sheikh', role: 'Patient', is_active: true, created_at: isoMonthDate(0, 2) },
          ])
          .returning();

        const recepUser = insertedUsers[1];
        const drAhmedUser = insertedUsers[2];
        const drFatimaUser = insertedUsers[3];
        const drKamranUser = insertedUsers[4];
        const tech1User = insertedUsers[5];
        const tech2User = insertedUsers[6];

        const insertedPatients = await tx
          .insert(patients)
          .values([
            { user_id: insertedUsers[7].user_id, first_name: 'Ali', last_name: 'Khan', date_of_birth: '1990-05-14', gender: 'Male', phone: '0311-0000001', email: 'ali.khan@example.com', address: 'Gulshan-e-Iqbal, Karachi', registered_at: isoMonthDate(4, 10) },
            { user_id: insertedUsers[8].user_id, first_name: 'Ayesha', last_name: 'Noor', date_of_birth: '1985-11-02', gender: 'Female', phone: '0311-0000002', email: 'ayesha.noor@example.com', address: 'North Nazimabad, Karachi', registered_at: isoMonthDate(3, 12) },
            { user_id: insertedUsers[9].user_id, first_name: 'Ali', last_name: 'Hassan', date_of_birth: '2001-03-21', gender: 'Male', phone: '0311-0000003', email: null, address: 'Korangi, Karachi', registered_at: isoMonthDate(2, 8) },
            { user_id: insertedUsers[10].user_id, first_name: 'Zainab', last_name: 'Fatima', date_of_birth: '2018-07-09', gender: 'Female', phone: '0311-0000004', email: null, address: 'Saddar, Karachi', registered_at: isoMonthDate(2, 19) },
            { user_id: insertedUsers[11].user_id, first_name: 'Bilal', last_name: 'Ahmed', date_of_birth: '1978-01-30', gender: 'Male', phone: '0311-0000005', email: 'bilal.a@example.com', address: 'DHA Phase 5, Karachi', registered_at: isoMonthDate(1, 5) },
            { user_id: insertedUsers[12].user_id, first_name: 'Maryam', last_name: 'Sheikh', date_of_birth: '1995-09-17', gender: 'Female', phone: '0311-0000006', email: null, address: 'Malir, Karachi', registered_at: isoMonthDate(0, 2) },
            { user_id: null, first_name: 'Usman', last_name: 'Tariq', date_of_birth: '1988-02-11', gender: 'Male', phone: '0312-4411223', email: 'usman.t@example.com', address: 'Clifton Block 4, Karachi', registered_at: isoMonthDate(1, 18) },
            { user_id: null, first_name: 'Sadia', last_name: 'Imran', date_of_birth: '1993-08-25', gender: 'Female', phone: '0333-8877661', email: 'sadia.imran@example.com', address: 'PECHS Block 6, Karachi', registered_at: isoMonthDate(0, 4) },
          ])
          .returning();

        const insertedPhysicians = await tx
          .insert(physicians)
          .values([
            { user_id: drAhmedUser.user_id, full_name: 'Dr. Ahmed Raza', specialization: 'General Physician', phone: '0300-1111111', consultation_fee: 1500, is_active: true },
            { user_id: drFatimaUser.user_id, full_name: 'Dr. Fatima Siddiqui', specialization: 'Internal Medicine', phone: '0300-2222222', consultation_fee: 2000, is_active: true },
            { user_id: drKamranUser.user_id, full_name: 'Dr. Kamran Ali', specialization: 'Pediatrics', phone: '0300-3333333', consultation_fee: 1800, is_active: true },
          ])
          .returning();

        const [doc1, doc2, doc3] = insertedPhysicians;

        await tx.insert(physicianAvailability).values([
          { physician_id: doc1.physician_id, day_of_week: 1, start_time: '09:00', end_time: '13:00' },
          { physician_id: doc1.physician_id, day_of_week: 3, start_time: '09:00', end_time: '13:00' },
          { physician_id: doc1.physician_id, day_of_week: 5, start_time: '09:00', end_time: '13:00' },
          { physician_id: doc2.physician_id, day_of_week: 2, start_time: '14:00', end_time: '18:00' },
          { physician_id: doc2.physician_id, day_of_week: 4, start_time: '14:00', end_time: '18:00' },
          { physician_id: doc3.physician_id, day_of_week: 1, start_time: '10:00', end_time: '14:00' },
          { physician_id: doc3.physician_id, day_of_week: 6, start_time: '10:00', end_time: '14:00' },
        ]);

        const insertedTests = await tx
          .insert(testTypes)
          .values([
            { test_name: 'Complete Blood Count (CBC)', sample_type: 'Blood', unit: 'g/dL', reference_range: 'Hb 12-17', price: 800, turnaround_hrs: 6 },
            { test_name: 'Blood Glucose (Fasting)', sample_type: 'Blood', unit: 'mg/dL', reference_range: '70-100', price: 300, turnaround_hrs: 4 },
            { test_name: 'Lipid Profile', sample_type: 'Blood', unit: 'mg/dL', reference_range: 'Chol < 200', price: 1500, turnaround_hrs: 24 },
            { test_name: 'Urine Routine Exam', sample_type: 'Urine', unit: null, reference_range: 'Normal', price: 400, turnaround_hrs: 4 },
            { test_name: 'Liver Function Test (LFT)', sample_type: 'Blood', unit: 'U/L', reference_range: 'ALT 7-56', price: 1200, turnaround_hrs: 24 },
          ])
          .returning();

        const [ttCbc, ttGlucose, ttLipid, ttUrine, ttLft] = insertedTests;
        const [p1, p2, p3, p4, p5, p6, p7, p8] = insertedPatients;

        const insertedAppts = await tx
          .insert(appointments)
          .values([
            { patient_id: p1.patient_id, physician_id: doc1.physician_id, booked_by: recepUser.user_id, appointment_date: isoMonthDate(4, 14), start_time: '09:00', status: 'Completed', reason: 'Fatigue and dizziness', diagnosis: 'Suspected anemia; blood work requested.', booking_source: 'Call', created_at: isoMonthDate(4, 13) },
            { patient_id: p3.patient_id, physician_id: doc1.physician_id, booked_by: recepUser.user_id, appointment_date: isoMonthDate(3, 18), start_time: '09:30', status: 'Completed', reason: 'Fever for 3 days', diagnosis: 'Viral fever; infection screen requested.', booking_source: 'Walk-in', created_at: isoMonthDate(3, 18) },
            { patient_id: p2.patient_id, physician_id: doc2.physician_id, booked_by: recepUser.user_id, appointment_date: isoMonthDate(2, 11), start_time: '14:00', status: 'Completed', reason: 'Routine checkup', diagnosis: 'Monitoring cholesterol and sugar.', booking_source: 'Call', created_at: isoMonthDate(2, 10) },
            { patient_id: p4.patient_id, physician_id: doc3.physician_id, booked_by: recepUser.user_id, appointment_date: isoMonthDate(1, 16), start_time: '10:00', status: 'Completed', reason: 'Burning urination', diagnosis: 'Suspected UTI.', booking_source: 'Walk-in', created_at: isoMonthDate(1, 16) },
            { patient_id: p7.patient_id, physician_id: doc2.physician_id, booked_by: recepUser.user_id, appointment_date: fiveDaysAgo, start_time: '14:30', status: 'Completed', reason: 'Annual metabolic panel', diagnosis: 'Elevated triglycerides; dietary counseling.', booking_source: 'Call', created_at: fiveDaysAgo },
            { patient_id: p8.patient_id, physician_id: doc1.physician_id, booked_by: recepUser.user_id, appointment_date: fourDaysAgo, start_time: '10:00', status: 'Completed', reason: 'Persistent migraine', diagnosis: 'Tension headache; CBC ordered.', booking_source: 'Walk-in', created_at: fourDaysAgo },
            { patient_id: p5.patient_id, physician_id: doc2.physician_id, booked_by: recepUser.user_id, appointment_date: threeDaysAgo, start_time: '15:00', status: 'Completed', reason: 'Follow-up liver check', diagnosis: 'Mild fatty liver markers.', booking_source: 'Call', created_at: threeDaysAgo },
            { patient_id: p2.patient_id, physician_id: doc1.physician_id, booked_by: recepUser.user_id, appointment_date: twoDaysAgo, start_time: '11:00', status: 'Completed', reason: 'Thyroid & glucose review', diagnosis: 'Glucose stable; continue lifestyle changes.', booking_source: 'Online', created_at: twoDaysAgo },
            { patient_id: p1.patient_id, physician_id: doc1.physician_id, booked_by: recepUser.user_id, appointment_date: yesterday, start_time: '09:30', status: 'Completed', reason: 'Hemoglobin follow-up', diagnosis: 'Responding well to iron supplements.', booking_source: 'Call', created_at: yesterday },
            { patient_id: p5.patient_id, physician_id: doc2.physician_id, booked_by: recepUser.user_id, appointment_date: today, start_time: '14:30', status: 'Checked-In', reason: 'Follow-up consultation', diagnosis: null, booking_source: 'Walk-in', created_at: today },
            { patient_id: p6.patient_id, physician_id: doc1.physician_id, booked_by: recepUser.user_id, appointment_date: today, start_time: '09:00', status: 'Scheduled', reason: 'Recurring headache', diagnosis: null, booking_source: 'Call', created_at: today },
            { patient_id: p1.patient_id, physician_id: doc1.physician_id, booked_by: recepUser.user_id, appointment_date: tomorrow, start_time: '09:00', status: 'Scheduled', reason: 'Review of reports', diagnosis: null, booking_source: 'Online', created_at: today },
          ])
          .returning();

        const insertedOrders = await tx
          .insert(testOrders)
          .values([
            { order_ref: 'ORD-000001', appointment_id: insertedAppts[0].appointment_id, physician_id: doc1.physician_id, test_type_id: ttCbc.test_type_id, ordered_at: isoMonthDate(4, 14), status: 'Completed', clinical_note: 'Check hemoglobin' },
            { order_ref: 'ORD-000002', appointment_id: insertedAppts[0].appointment_id, physician_id: doc1.physician_id, test_type_id: ttGlucose.test_type_id, ordered_at: isoMonthDate(4, 14), status: 'Completed', clinical_note: 'Fasting glucose' },
            { order_ref: 'ORD-000003', appointment_id: insertedAppts[1].appointment_id, physician_id: doc1.physician_id, test_type_id: ttCbc.test_type_id, ordered_at: isoMonthDate(3, 18), status: 'In Progress', clinical_note: 'Infection screen' },
            { order_ref: 'ORD-000004', appointment_id: insertedAppts[2].appointment_id, physician_id: doc2.physician_id, test_type_id: ttLipid.test_type_id, ordered_at: isoMonthDate(2, 11), status: 'Completed', clinical_note: 'Annual lipid check' },
            { order_ref: 'ORD-000005', appointment_id: insertedAppts[2].appointment_id, physician_id: doc2.physician_id, test_type_id: ttGlucose.test_type_id, ordered_at: isoMonthDate(2, 11), status: 'In Progress', clinical_note: 'Fasting glucose' },
            { order_ref: 'ORD-000006', appointment_id: insertedAppts[3].appointment_id, physician_id: doc3.physician_id, test_type_id: ttUrine.test_type_id, ordered_at: isoMonthDate(1, 16), status: 'Completed', clinical_note: 'Rule out UTI' },
            { order_ref: 'ORD-000007', appointment_id: insertedAppts[4].appointment_id, physician_id: doc2.physician_id, test_type_id: ttLipid.test_type_id, ordered_at: fiveDaysAgo, status: 'Completed', clinical_note: 'Lipid follow-up' },
            { order_ref: 'ORD-000008', appointment_id: insertedAppts[5].appointment_id, physician_id: doc1.physician_id, test_type_id: ttCbc.test_type_id, ordered_at: fourDaysAgo, status: 'Sample Collected', clinical_note: 'Baseline CBC' },
            { order_ref: 'ORD-000009', appointment_id: insertedAppts[6].appointment_id, physician_id: doc2.physician_id, test_type_id: ttLft.test_type_id, ordered_at: threeDaysAgo, status: 'Completed', clinical_note: 'Hepatic panel' },
            { order_ref: 'ORD-000010', appointment_id: insertedAppts[9].appointment_id, physician_id: doc2.physician_id, test_type_id: ttLft.test_type_id, ordered_at: today, status: 'Ordered', clinical_note: 'Repeat ALT check' },
          ])
          .returning();

        await tx.insert(samples).values([
          { barcode: 'SMP-000001', order_id: insertedOrders[0].order_id, collected_by: tech1User.user_id, collected_at: `${isoMonthDate(4, 14)} 09:45`, status: 'Completed', remarks: null },
          { barcode: 'SMP-000002', order_id: insertedOrders[1].order_id, collected_by: tech1User.user_id, collected_at: `${isoMonthDate(4, 14)} 09:45`, status: 'Completed', remarks: null },
          { barcode: 'SMP-000003', order_id: insertedOrders[2].order_id, collected_by: tech1User.user_id, collected_at: `${isoMonthDate(3, 18)} 10:15`, status: 'In Progress', remarks: null },
          { barcode: 'SMP-000004', order_id: insertedOrders[3].order_id, collected_by: tech2User.user_id, collected_at: `${isoMonthDate(2, 11)} 14:30`, status: 'Completed', remarks: null },
          { barcode: 'SMP-000005', order_id: insertedOrders[4].order_id, collected_by: tech1User.user_id, collected_at: `${isoMonthDate(2, 11)} 14:35`, status: 'In Progress', remarks: null },
          { barcode: 'SMP-000006', order_id: insertedOrders[5].order_id, collected_by: tech2User.user_id, collected_at: `${isoMonthDate(1, 16)} 10:30`, status: 'Completed', remarks: null },
          { barcode: 'SMP-000007', order_id: insertedOrders[6].order_id, collected_by: tech2User.user_id, collected_at: `${fiveDaysAgo} 15:05`, status: 'Completed', remarks: null },
          { barcode: 'SMP-000008', order_id: insertedOrders[7].order_id, collected_by: tech1User.user_id, collected_at: `${fourDaysAgo} 10:40`, status: 'Collected', remarks: null },
          { barcode: 'SMP-000009', order_id: insertedOrders[8].order_id, collected_by: tech2User.user_id, collected_at: `${threeDaysAgo} 15:20`, status: 'Completed', remarks: null },
          { barcode: 'SMP-000010', order_id: insertedOrders[9].order_id, collected_by: null, collected_at: null, status: 'Pending Collection', remarks: null },
        ]);

        await tx.insert(labResults).values([
          { order_id: insertedOrders[0].order_id, result_value: '9.8', flag: 'Low', remarks: 'Mild anemia', entered_by: tech1User.user_id, entered_at: `${isoMonthDate(4, 14)} 15:20` },
          { order_id: insertedOrders[1].order_id, result_value: '92', flag: 'Normal', remarks: null, entered_by: tech1User.user_id, entered_at: `${isoMonthDate(4, 14)} 14:05` },
          { order_id: insertedOrders[3].order_id, result_value: '245', flag: 'High', remarks: 'Total cholesterol elevated', entered_by: tech2User.user_id, entered_at: `${isoMonthDate(2, 12)} 11:10` },
          { order_id: insertedOrders[5].order_id, result_value: 'Pus cells 12-15/HPF', flag: 'Abnormal', remarks: 'Suggests infection', entered_by: tech2User.user_id, entered_at: `${isoMonthDate(1, 16)} 13:50` },
          { order_id: insertedOrders[6].order_id, result_value: '215', flag: 'High', remarks: 'Borderline improvement', entered_by: tech2User.user_id, entered_at: `${fiveDaysAgo} 18:10` },
          { order_id: insertedOrders[8].order_id, result_value: '64', flag: 'High', remarks: 'ALT mildly elevated', entered_by: tech2User.user_id, entered_at: `${threeDaysAgo} 18:45` },
        ]);
      });
    } catch (error) {
      seedPromise = null;
      console.error('Database seed check failed:', error);
      throw new Error('Database initialization failed. Please try again later.', { cause: error });
    }
  })();
  return seedPromise;
}

export async function getUserByUid(uid: string): Promise<UserAccount | null> {
  try {
    const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return rows[0] ? toSafeUser(rows[0]) : null;
  } catch (error) {
    console.error('getUserByUid failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function syncFirebaseUser(params: {
  uid: string;
  email: string;
  displayName?: string;
  portalType?: 'staff' | 'patient';
}): Promise<UserAccount> {
  try {
    await ensureSeedData();
    const emailLower = params.email.trim().toLowerCase();
    const fullName = params.displayName?.trim() || emailLower.split('@')[0] || 'MediTrace User';
    const today = new Date().toISOString().slice(0, 10);

    // 1. Existing user with this Firebase UID
    const byUid = await db.select().from(users).where(eq(users.uid, params.uid)).limit(1);
    if (byUid[0]) {
      const updated = await db
        .insert(users)
        .values({
          uid: params.uid,
          email: emailLower,
          username: byUid[0].username,
          password_hash: byUid[0].password_hash,
          full_name: byUid[0].full_name,
          role: byUid[0].role,
          is_active: byUid[0].is_active,
          created_at: byUid[0].created_at,
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: { email: emailLower },
        })
        .returning();

      if (!updated[0].is_active) {
        throw new HttpError(403, 'This account has been deactivated by a clinic administrator.');
      }
      if (updated[0].role === 'Patient') {
        await ensurePatientProfileForUser(updated[0], emailLower);
      }
      return toSafeUser(updated[0]);
    }

    // 2. Match existing pre-provisioned staff or patient account by email
    const byEmail = await db
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = ${emailLower}`)
      .limit(1);

    if (byEmail[0]) {
      if (!byEmail[0].is_active) {
        throw new HttpError(403, 'This account has been deactivated by a clinic administrator.');
      }
      const linked = await db
        .update(users)
        .set({ uid: params.uid, email: emailLower })
        .where(eq(users.user_id, byEmail[0].user_id))
        .returning();

      if (linked[0].role === 'Patient') {
        await ensurePatientProfileForUser(linked[0], emailLower);
      }
      return toSafeUser(linked[0]);
    }

    // 3. New user sign-in
    const portal = params.portalType ?? 'patient';
    if (portal === 'staff') {
      const existingClaimedAdmin = await db
        .select({ id: users.user_id })
        .from(users)
        .where(and(eq(users.role, 'Administrator'), sql`${users.uid} is not null`))
        .limit(1);

      const isOwner = emailLower === OWNER_ADMIN_EMAIL || existingClaimedAdmin.length === 0;
      if (!isOwner) {
        throw new HttpError(
          403,
          'Your Google account is not registered as clinic staff. Ask an Administrator to add your email in Staff Management, or sign in via the Patient Portal.'
        );
      }

      const usernameCandidate = `admin_${params.uid.slice(0, 8)}`;
      const upserted = await db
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
      return toSafeUser(upserted[0]);
    }

    // Patient Portal auto-registration
    const usernameCandidate = `pat_${params.uid.slice(0, 8)}`;
    const upsertedPatientUser = await db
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

    await ensurePatientProfileForUser(upsertedPatientUser[0], emailLower);
    return toSafeUser(upsertedPatientUser[0]);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('syncFirebaseUser failed:', error);
    throw new Error('Authentication sync failed. Please try again later.', { cause: error });
  }
}

async function ensurePatientProfileForUser(userRow: typeof users.$inferSelect, email: string): Promise<void> {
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

export async function getDatabaseSnapshotForUser(user: UserAccount): Promise<MediTraceDatabase> {
  try {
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
              .where(sql`${appointments.patient_id} IN (${sql.join(myPatientIds.map((id) => sql`${id}`), sql`, `)})`)
              .orderBy(desc(appointments.appointment_id))
          : [];

      const myApptIds = myAppointments.map((a) => a.appointment_id);
      const myOrders =
        myApptIds.length > 0
          ? await db
              .select()
              .from(testOrders)
              .where(sql`${testOrders.appointment_id} IN (${sql.join(myApptIds.map((id) => sql`${id}`), sql`, `)})`)
              .orderBy(desc(testOrders.order_id))
          : [];

      const myOrderIds = myOrders.map((o) => o.order_id);
      const [mySamples, myResults] =
        myOrderIds.length > 0
          ? await Promise.all([
              db
                .select()
                .from(samples)
                .where(sql`${samples.order_id} IN (${sql.join(myOrderIds.map((id) => sql`${id}`), sql`, `)})`),
              db
                .select()
                .from(labResults)
                .where(sql`${labResults.order_id} IN (${sql.join(myOrderIds.map((id) => sql`${id}`), sql`, `)})`),
            ])
          : [[], []];

      return {
        users: [user],
        patients: myPatients.map((p) => ({ ...p, gender: p.gender as Gender })),
        physicians: allPhysicians,
        availability: allAvailability,
        appointments: myAppointments.map((a) => ({
          ...a,
          status: a.status as AppointmentStatus,
          booking_source: a.booking_source as BookingSource,
        })),
        testTypes: allTestTypes.map((t) => ({ ...t, sample_type: t.sample_type as MediTraceDatabase['testTypes'][number]['sample_type'] })),
        orders: myOrders.map((o) => ({ ...o, status: o.status as MediTraceDatabase['orders'][number]['status'] })),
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
      physicians: allPhysicians,
      availability: allAvailability,
      appointments: allAppointments.map((a) => ({
        ...a,
        status: a.status as AppointmentStatus,
        booking_source: a.booking_source as BookingSource,
      })),
      testTypes: allTestTypes.map((t) => ({ ...t, sample_type: t.sample_type as MediTraceDatabase['testTypes'][number]['sample_type'] })),
      orders: allOrders.map((o) => ({ ...o, status: o.status as MediTraceDatabase['orders'][number]['status'] })),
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
    const today = new Date().toISOString().slice(0, 10);
    const first = input.first_name.trim();
    const last = input.last_name.trim();
    const phone = input.phone.trim();
    if (!first || !last || !input.date_of_birth || !phone) {
      throw new HttpError(400, 'First name, last name, date of birth, and phone are required.');
    }

    return await db.transaction(async (tx) => {
      // If a signed-in Patient is updating their auto-created profile
      if (actor.role === 'Patient') {
        const existingPat = await tx
          .select()
          .from(patients)
          .where(eq(patients.user_id, actor.user_id))
          .limit(1);

        if (existingPat[0]) {
          const [updated] = await tx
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
            .where(eq(patients.patient_id, existingPat[0].patient_id))
            .returning();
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
      const [newUser] = await tx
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
        .returning();

      const [newPatient] = await tx
        .insert(patients)
        .values({
          user_id: newUser.user_id,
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
      const [cancelled] = await db
        .update(appointments)
        .set({ status: 'Cancelled' })
        .where(eq(appointments.appointment_id, appointmentId))
        .returning();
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

    const [updated] = await db
      .update(appointments)
      .set(patch)
      .where(eq(appointments.appointment_id, appointmentId))
      .returning();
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
      const [insertedOrder] = await tx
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
        .returning();

      const finalOrderRef = padRef('ORD', insertedOrder.order_id);
      const [order] = await tx
        .update(testOrders)
        .set({ order_ref: finalOrderRef })
        .where(eq(testOrders.order_id, insertedOrder.order_id))
        .returning();

      const tempBarcode = `SMP-TMP-${crypto.randomBytes(4).toString('hex')}`;
      const [insertedSample] = await tx
        .insert(samples)
        .values({
          barcode: tempBarcode,
          order_id: order.order_id,
          collected_by: null,
          collected_at: null,
          status: 'Pending Collection',
          remarks: null,
        })
        .returning();

      const finalBarcode = padRef('SMP', insertedSample.sample_id);
      const [sample] = await tx
        .update(samples)
        .set({ barcode: finalBarcode })
        .where(eq(samples.sample_id, insertedSample.sample_id))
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
    return await db.transaction(async (tx) => {
      const rows = await tx.select().from(samples).where(eq(samples.sample_id, sampleId)).limit(1);
      const sample = rows[0];
      if (!sample) throw new HttpError(404, 'Sample not found.');
      if (sample.status === 'Completed') {
        throw new HttpError(400, 'A completed sample cannot be changed.');
      }

      const nowStamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
      const orderStatusMap: Record<SampleStatus, 'Ordered' | 'Sample Collected' | 'In Progress' | 'Completed'> = {
        'Pending Collection': 'Ordered',
        Collected: 'Sample Collected',
        'In Progress': 'In Progress',
        Completed: 'Completed',
        Rejected: 'Ordered',
      };

      const [updatedSample] = await tx
        .update(samples)
        .set({
          status,
          collected_by: sample.collected_by ?? actorUserId,
          collected_at: status === 'Collected' && !sample.collected_at ? nowStamp : sample.collected_at,
        })
        .where(eq(samples.sample_id, sampleId))
        .returning();

      await tx
        .update(testOrders)
        .set({ status: orderStatusMap[status] })
        .where(eq(testOrders.order_id, sample.order_id));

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
    const cleanUsername = input.username.trim();
    const cleanEmail = input.email?.trim().toLowerCase() || null;

    const existing = await db
      .select({ id: users.user_id })
      .from(users)
      .where(sql`lower(${users.username}) = ${cleanUsername.toLowerCase()}`)
      .limit(1);
    if (existing.length > 0) {
      throw new HttpError(409, 'That username is already taken.');
    }

    if (cleanEmail) {
      const existingEmail = await db
        .select({ id: users.user_id })
        .from(users)
        .where(sql`lower(${users.email}) = ${cleanEmail}`)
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

      if (input.role === 'Physician') {
        const [newDoc] = await tx
          .insert(physicians)
          .values({
            user_id: newUser.user_id,
            full_name: input.full_name.trim(),
            specialization: input.specialization?.trim() || 'General Medicine',
            phone: input.phone?.trim() || null,
            consultation_fee: 1500,
            is_active: true,
          })
          .returning();

        await tx.insert(physicianAvailability).values([
          { physician_id: newDoc.physician_id, day_of_week: 1, start_time: '09:00', end_time: '13:00' },
          { physician_id: newDoc.physician_id, day_of_week: 3, start_time: '09:00', end_time: '13:00' },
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
    const rows = await db.select().from(users).where(eq(users.user_id, userId)).limit(1);
    if (!rows[0]) throw new HttpError(404, 'User not found.');
    const [updated] = await db
      .update(users)
      .set({ is_active: !rows[0].is_active })
      .where(eq(users.user_id, userId))
      .returning();
    return toSafeUser(updated);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('toggleUserActiveDb failed:', error);
    throw new Error('Unable to update account status. Please try again later.', { cause: error });
  }
}

export async function togglePhysicianActiveDb(physicianId: number) {
  try {
    const rows = await db
      .select()
      .from(physicians)
      .where(eq(physicians.physician_id, physicianId))
      .limit(1);
    if (!rows[0]) throw new HttpError(404, 'Physician not found.');
    const [updated] = await db
      .update(physicians)
      .set({ is_active: !rows[0].is_active })
      .where(eq(physicians.physician_id, physicianId))
      .returning();
    return updated;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error('togglePhysicianActiveDb failed:', error);
    throw new Error('Unable to update physician status. Please try again later.', { cause: error });
  }
}
