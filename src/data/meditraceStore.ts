import {
  Appointment,
  AppointmentStatus,
  BookingSource,
  Gender,
  MediTraceDatabase,
  Patient,
  ResultFlag,
  SampleStatus,
  StaffRole,
} from '../types/meditrace';

const STORAGE_KEY = 'meditrace_db_v1';
export const REGISTRATION_FEE = 500;

export function getPhysicianFee(physician?: {
  consultation_fee?: number;
  specialization?: string;
}): number {
  if (typeof physician?.consultation_fee === 'number' && physician.consultation_fee > 0) {
    return physician.consultation_fee;
  }
  const spec = physician?.specialization?.toLowerCase() ?? '';
  if (spec.includes('internal')) return 2000;
  if (spec.includes('pediatric')) return 1800;
  return 1500;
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

export function createSeedDatabase(): MediTraceDatabase {
  const today = isoDateDaysOffset(0);
  const yesterday = isoDateDaysOffset(-1);
  const twoDaysAgo = isoDateDaysOffset(-2);
  const threeDaysAgo = isoDateDaysOffset(-3);
  const fourDaysAgo = isoDateDaysOffset(-4);
  const fiveDaysAgo = isoDateDaysOffset(-5);
  const tomorrow = isoDateDaysOffset(1);

  return {
    users: [
      { user_id: 1, username: 'admin', password: 'admin123', full_name: 'Clinic Administrator', role: 'Administrator', is_active: true, created_at: isoMonthDate(5, 1) },
      { user_id: 2, username: 'recep1', password: 'recep123', full_name: 'Sana Malik', role: 'Receptionist', is_active: true, created_at: isoMonthDate(5, 1) },
      { user_id: 3, username: 'dr.ahmed', password: 'doc123', full_name: 'Dr. Ahmed Raza', role: 'Physician', is_active: true, created_at: isoMonthDate(5, 1) },
      { user_id: 4, username: 'dr.fatima', password: 'doc123', full_name: 'Dr. Fatima Siddiqui', role: 'Physician', is_active: true, created_at: isoMonthDate(5, 1) },
      { user_id: 5, username: 'dr.kamran', password: 'doc123', full_name: 'Dr. Kamran Ali', role: 'Physician', is_active: true, created_at: isoMonthDate(5, 1) },
      { user_id: 6, username: 'tech1', password: 'tech123', full_name: 'Imran Qureshi', role: 'LabTechnician', is_active: true, created_at: isoMonthDate(5, 1) },
      { user_id: 7, username: 'tech2', password: 'tech123', full_name: 'Hina Baig', role: 'LabTechnician', is_active: true, created_at: isoMonthDate(5, 1) },
      { user_id: 8, username: '1', password: 'pat123', full_name: 'Ali Khan', role: 'Patient', is_active: true, created_at: isoMonthDate(4, 10) },
      { user_id: 9, username: '2', password: 'pat123', full_name: 'Ayesha Noor', role: 'Patient', is_active: true, created_at: isoMonthDate(3, 12) },
      { user_id: 10, username: '3', password: 'pat123', full_name: 'Ali Hassan', role: 'Patient', is_active: true, created_at: isoMonthDate(2, 8) },
      { user_id: 11, username: '4', password: 'pat123', full_name: 'Zainab Fatima', role: 'Patient', is_active: true, created_at: isoMonthDate(2, 19) },
      { user_id: 12, username: '5', password: 'pat123', full_name: 'Bilal Ahmed', role: 'Patient', is_active: true, created_at: isoMonthDate(1, 5) },
      { user_id: 13, username: '6', password: 'pat123', full_name: 'Maryam Sheikh', role: 'Patient', is_active: true, created_at: isoMonthDate(0, 2) },
    ],
    patients: [
      { patient_id: 1, user_id: 8, first_name: 'Ali', last_name: 'Khan', date_of_birth: '1990-05-14', gender: 'Male', phone: '0311-0000001', email: 'ali.khan@example.com', address: 'Gulshan-e-Iqbal, Karachi', registered_at: isoMonthDate(4, 10) },
      { patient_id: 2, user_id: 9, first_name: 'Ayesha', last_name: 'Noor', date_of_birth: '1985-11-02', gender: 'Female', phone: '0311-0000002', email: 'ayesha.noor@example.com', address: 'North Nazimabad, Karachi', registered_at: isoMonthDate(3, 12) },
      { patient_id: 3, user_id: 10, first_name: 'Ali', last_name: 'Hassan', date_of_birth: '2001-03-21', gender: 'Male', phone: '0311-0000003', email: null, address: 'Korangi, Karachi', registered_at: isoMonthDate(2, 8) },
      { patient_id: 4, user_id: 11, first_name: 'Zainab', last_name: 'Fatima', date_of_birth: '2018-07-09', gender: 'Female', phone: '0311-0000004', email: null, address: 'Saddar, Karachi', registered_at: isoMonthDate(2, 19) },
      { patient_id: 5, user_id: 12, first_name: 'Bilal', last_name: 'Ahmed', date_of_birth: '1978-01-30', gender: 'Male', phone: '0311-0000005', email: 'bilal.a@example.com', address: 'DHA Phase 5, Karachi', registered_at: isoMonthDate(1, 5) },
      { patient_id: 6, user_id: 13, first_name: 'Maryam', last_name: 'Sheikh', date_of_birth: '1995-09-17', gender: 'Female', phone: '0311-0000006', email: null, address: 'Malir, Karachi', registered_at: isoMonthDate(0, 2) },
      { patient_id: 7, user_id: null, first_name: 'Usman', last_name: 'Tariq', date_of_birth: '1988-02-11', gender: 'Male', phone: '0312-4411223', email: 'usman.t@example.com', address: 'Clifton Block 4, Karachi', registered_at: isoMonthDate(1, 18) },
      { patient_id: 8, user_id: null, first_name: 'Sadia', last_name: 'Imran', date_of_birth: '1993-08-25', gender: 'Female', phone: '0333-8877661', email: 'sadia.imran@example.com', address: 'PECHS Block 6, Karachi', registered_at: isoMonthDate(0, 4) },
    ],
    physicians: [
      { physician_id: 1, user_id: 3, full_name: 'Dr. Ahmed Raza', specialization: 'General Physician', phone: '0300-1111111', consultation_fee: 1500, is_active: true },
      { physician_id: 2, user_id: 4, full_name: 'Dr. Fatima Siddiqui', specialization: 'Internal Medicine', phone: '0300-2222222', consultation_fee: 2000, is_active: true },
      { physician_id: 3, user_id: 5, full_name: 'Dr. Kamran Ali', specialization: 'Pediatrics', phone: '0300-3333333', consultation_fee: 1800, is_active: true },
    ],
    availability: [
      { availability_id: 1, physician_id: 1, day_of_week: 1, start_time: '09:00', end_time: '13:00' },
      { availability_id: 2, physician_id: 1, day_of_week: 3, start_time: '09:00', end_time: '13:00' },
      { availability_id: 3, physician_id: 1, day_of_week: 5, start_time: '09:00', end_time: '13:00' },
      { availability_id: 4, physician_id: 2, day_of_week: 2, start_time: '14:00', end_time: '18:00' },
      { availability_id: 5, physician_id: 2, day_of_week: 4, start_time: '14:00', end_time: '18:00' },
      { availability_id: 6, physician_id: 3, day_of_week: 1, start_time: '10:00', end_time: '14:00' },
      { availability_id: 7, physician_id: 3, day_of_week: 6, start_time: '10:00', end_time: '14:00' },
    ],
    appointments: [
      { appointment_id: 1, patient_id: 1, physician_id: 1, booked_by: 2, appointment_date: isoMonthDate(4, 14), start_time: '09:00', status: 'Completed', reason: 'Fatigue and dizziness', diagnosis: 'Suspected anemia; blood work requested.', booking_source: 'Call', created_at: isoMonthDate(4, 13) },
      { appointment_id: 2, patient_id: 3, physician_id: 1, booked_by: 2, appointment_date: isoMonthDate(3, 18), start_time: '09:30', status: 'Completed', reason: 'Fever for 3 days', diagnosis: 'Viral fever; infection screen requested.', booking_source: 'Walk-in', created_at: isoMonthDate(3, 18) },
      { appointment_id: 3, patient_id: 2, physician_id: 2, booked_by: 2, appointment_date: isoMonthDate(2, 11), start_time: '14:00', status: 'Completed', reason: 'Routine checkup', diagnosis: 'Monitoring cholesterol and sugar.', booking_source: 'Call', created_at: isoMonthDate(2, 10) },
      { appointment_id: 4, patient_id: 4, physician_id: 3, booked_by: 2, appointment_date: isoMonthDate(1, 16), start_time: '10:00', status: 'Completed', reason: 'Burning urination', diagnosis: 'Suspected UTI.', booking_source: 'Walk-in', created_at: isoMonthDate(1, 16) },
      { appointment_id: 5, patient_id: 7, physician_id: 2, booked_by: 2, appointment_date: fiveDaysAgo, start_time: '14:30', status: 'Completed', reason: 'Annual metabolic panel', diagnosis: 'Elevated triglycerides; dietary counseling.', booking_source: 'Call', created_at: fiveDaysAgo },
      { appointment_id: 6, patient_id: 8, physician_id: 1, booked_by: 2, appointment_date: fourDaysAgo, start_time: '10:00', status: 'Completed', reason: 'Persistent migraine', diagnosis: 'Tension headache; CBC ordered.', booking_source: 'Walk-in', created_at: fourDaysAgo },
      { appointment_id: 7, patient_id: 5, physician_id: 2, booked_by: 2, appointment_date: threeDaysAgo, start_time: '15:00', status: 'Completed', reason: 'Follow-up liver check', diagnosis: 'Mild fatty liver markers.', booking_source: 'Call', created_at: threeDaysAgo },
      { appointment_id: 8, patient_id: 2, physician_id: 1, booked_by: 2, appointment_date: twoDaysAgo, start_time: '11:00', status: 'Completed', reason: 'Thyroid & glucose review', diagnosis: 'Glucose stable; continue lifestyle changes.', booking_source: 'Online', created_at: twoDaysAgo },
      { appointment_id: 9, patient_id: 1, physician_id: 1, booked_by: 2, appointment_date: yesterday, start_time: '09:30', status: 'Completed', reason: 'Hemoglobin follow-up', diagnosis: 'Responding well to iron supplements.', booking_source: 'Call', created_at: yesterday },
      { appointment_id: 10, patient_id: 5, physician_id: 2, booked_by: 2, appointment_date: today, start_time: '14:30', status: 'Checked-In', reason: 'Follow-up consultation', diagnosis: null, booking_source: 'Walk-in', created_at: today },
      { appointment_id: 11, patient_id: 6, physician_id: 1, booked_by: 2, appointment_date: today, start_time: '09:00', status: 'Scheduled', reason: 'Recurring headache', diagnosis: null, booking_source: 'Call', created_at: today },
      { appointment_id: 12, patient_id: 1, physician_id: 1, booked_by: 2, appointment_date: tomorrow, start_time: '09:00', status: 'Scheduled', reason: 'Review of reports', diagnosis: null, booking_source: 'Online', created_at: today },
    ],
    testTypes: [
      { test_type_id: 1, test_name: 'Complete Blood Count (CBC)', sample_type: 'Blood', unit: 'g/dL', reference_range: 'Hb 12-17', price: 800, turnaround_hrs: 6 },
      { test_type_id: 2, test_name: 'Blood Glucose (Fasting)', sample_type: 'Blood', unit: 'mg/dL', reference_range: '70-100', price: 300, turnaround_hrs: 4 },
      { test_type_id: 3, test_name: 'Lipid Profile', sample_type: 'Blood', unit: 'mg/dL', reference_range: 'Chol < 200', price: 1500, turnaround_hrs: 24 },
      { test_type_id: 4, test_name: 'Urine Routine Exam', sample_type: 'Urine', unit: null, reference_range: 'Normal', price: 400, turnaround_hrs: 4 },
      { test_type_id: 5, test_name: 'Liver Function Test (LFT)', sample_type: 'Blood', unit: 'U/L', reference_range: 'ALT 7-56', price: 1200, turnaround_hrs: 24 },
    ],
    orders: [
      { order_id: 1, order_ref: 'ORD-000001', appointment_id: 1, physician_id: 1, test_type_id: 1, ordered_at: isoMonthDate(4, 14), status: 'Completed', clinical_note: 'Check hemoglobin' },
      { order_id: 2, order_ref: 'ORD-000002', appointment_id: 1, physician_id: 1, test_type_id: 2, ordered_at: isoMonthDate(4, 14), status: 'Completed', clinical_note: 'Fasting glucose' },
      { order_id: 3, order_ref: 'ORD-000003', appointment_id: 2, physician_id: 1, test_type_id: 1, ordered_at: isoMonthDate(3, 18), status: 'In Progress', clinical_note: 'Infection screen' },
      { order_id: 4, order_ref: 'ORD-000004', appointment_id: 3, physician_id: 2, test_type_id: 3, ordered_at: isoMonthDate(2, 11), status: 'Completed', clinical_note: 'Annual lipid check' },
      { order_id: 5, order_ref: 'ORD-000005', appointment_id: 3, physician_id: 2, test_type_id: 2, ordered_at: isoMonthDate(2, 11), status: 'In Progress', clinical_note: 'Fasting glucose' },
      { order_id: 6, order_ref: 'ORD-000006', appointment_id: 4, physician_id: 3, test_type_id: 4, ordered_at: isoMonthDate(1, 16), status: 'Completed', clinical_note: 'Rule out UTI' },
      { order_id: 7, order_ref: 'ORD-000007', appointment_id: 5, physician_id: 2, test_type_id: 3, ordered_at: fiveDaysAgo, status: 'Completed', clinical_note: 'Lipid follow-up' },
      { order_id: 8, order_ref: 'ORD-000008', appointment_id: 6, physician_id: 1, test_type_id: 1, ordered_at: fourDaysAgo, status: 'Sample Collected', clinical_note: 'Baseline CBC' },
      { order_id: 9, order_ref: 'ORD-000009', appointment_id: 7, physician_id: 2, test_type_id: 5, ordered_at: threeDaysAgo, status: 'Completed', clinical_note: 'Hepatic panel' },
      { order_id: 10, order_ref: 'ORD-000010', appointment_id: 10, physician_id: 2, test_type_id: 5, ordered_at: today, status: 'Ordered', clinical_note: 'Repeat ALT check' },
    ],
    samples: [
      { sample_id: 1, barcode: 'SMP-000001', order_id: 1, collected_by: 6, collected_at: `${isoMonthDate(4, 14)} 09:45`, status: 'Completed', remarks: null },
      { sample_id: 2, barcode: 'SMP-000002', order_id: 2, collected_by: 6, collected_at: `${isoMonthDate(4, 14)} 09:45`, status: 'Completed', remarks: null },
      { sample_id: 3, barcode: 'SMP-000003', order_id: 3, collected_by: 6, collected_at: `${isoMonthDate(3, 18)} 10:15`, status: 'In Progress', remarks: null },
      { sample_id: 4, barcode: 'SMP-000004', order_id: 4, collected_by: 7, collected_at: `${isoMonthDate(2, 11)} 14:30`, status: 'Completed', remarks: null },
      { sample_id: 5, barcode: 'SMP-000005', order_id: 5, collected_by: 6, collected_at: `${isoMonthDate(2, 11)} 14:35`, status: 'In Progress', remarks: null },
      { sample_id: 6, barcode: 'SMP-000006', order_id: 6, collected_by: 7, collected_at: `${isoMonthDate(1, 16)} 10:30`, status: 'Completed', remarks: null },
      { sample_id: 7, barcode: 'SMP-000007', order_id: 7, collected_by: 7, collected_at: `${fiveDaysAgo} 15:05`, status: 'Completed', remarks: null },
      { sample_id: 8, barcode: 'SMP-000008', order_id: 8, collected_by: 6, collected_at: `${fourDaysAgo} 10:40`, status: 'Collected', remarks: null },
      { sample_id: 9, barcode: 'SMP-000009', order_id: 9, collected_by: 7, collected_at: `${threeDaysAgo} 15:20`, status: 'Completed', remarks: null },
      { sample_id: 10, barcode: 'SMP-000010', order_id: 10, collected_by: null, collected_at: null, status: 'Pending Collection', remarks: null },
    ],
    results: [
      { result_id: 1, order_id: 1, result_value: '9.8', flag: 'Low', remarks: 'Mild anemia', entered_by: 6, entered_at: `${isoMonthDate(4, 14)} 15:20` },
      { result_id: 2, order_id: 2, result_value: '92', flag: 'Normal', remarks: null, entered_by: 6, entered_at: `${isoMonthDate(4, 14)} 14:05` },
      { result_id: 3, order_id: 4, result_value: '245', flag: 'High', remarks: 'Total cholesterol elevated', entered_by: 7, entered_at: `${isoMonthDate(2, 12)} 11:10` },
      { result_id: 4, order_id: 6, result_value: 'Pus cells 12-15/HPF', flag: 'Abnormal', remarks: 'Suggests infection', entered_by: 7, entered_at: `${isoMonthDate(1, 16)} 13:50` },
      { result_id: 5, order_id: 7, result_value: '215', flag: 'High', remarks: 'Borderline improvement', entered_by: 7, entered_at: `${fiveDaysAgo} 18:10` },
      { result_id: 6, order_id: 9, result_value: '64', flag: 'High', remarks: 'ALT mildly elevated', entered_by: 7, entered_at: `${threeDaysAgo} 18:45` },
    ],
    counters: {
      user: 13,
      patient: 8,
      physician: 3,
      appointment: 12,
      order: 10,
      sample: 10,
      result: 6,
    },
  };
}

export function loadDatabase(): MediTraceDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedDatabase();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    return JSON.parse(raw) as MediTraceDatabase;
  } catch {
    return createSeedDatabase();
  }
}

export function saveDatabase(db: MediTraceDatabase): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // ignore storage quota errors
  }
}

export function padRef(prefix: string, num: number): string {
  return `${prefix}-${String(num).padStart(6, '0')}`;
}

export function randomTempPassword(): string {
  return Math.random().toString(16).slice(2, 8);
}

export function getFreeSlotsForDoctor(
  db: MediTraceDatabase,
  physicianId: number,
  dateStr: string
): string[] {
  if (!physicianId || !dateStr) return [];
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return [];
  // JS getDay: 0=Sun..6=Sat -> ISO weekday 1=Mon..7=Sun
  const jsDay = d.getDay();
  const isoDay = jsDay === 0 ? 7 : jsDay;

  const windows = db.availability.filter(
    (a) => a.physician_id === physicianId && a.day_of_week === isoDay
  );
  const taken = new Set(
    db.appointments
      .filter(
        (a) =>
          a.physician_id === physicianId &&
          a.appointment_date === dateStr &&
          a.status !== 'Cancelled'
      )
      .map((a) => a.start_time)
  );

  const slots: string[] = [];
  for (const w of windows) {
    const [sh, sm] = w.start_time.split(':').map(Number);
    const [eh, em] = w.end_time.split(':').map(Number);
    let cur = sh * 60 + sm;
    const end = eh * 60 + em;
    while (cur + 30 <= end) {
      const hh = String(Math.floor(cur / 60)).padStart(2, '0');
      const mm = String(cur % 60).padStart(2, '0');
      const label = `${hh}:${mm}`;
      if (!taken.has(label)) {
        slots.push(label);
      }
      cur += 30;
    }
  }
  return slots;
}

export function registerPatientRecord(
  db: MediTraceDatabase,
  input: {
    first_name: string;
    last_name: string;
    date_of_birth: string;
    gender: Gender;
    phone: string;
    email: string;
    address: string;
  }
): { db: MediTraceDatabase; patient: Patient; tempPassword: string } {
  const nextPid = db.counters.patient + 1;
  const nextUid = db.counters.user + 1;
  const tempPassword = randomTempPassword();
  const today = new Date().toISOString().slice(0, 10);

  const newUser = {
    user_id: nextUid,
    username: String(nextPid),
    password: tempPassword,
    full_name: `${input.first_name.trim()} ${input.last_name.trim()}`,
    role: 'Patient' as const,
    is_active: true,
    created_at: today,
  };

  const newPatient: Patient = {
    patient_id: nextPid,
    user_id: nextUid,
    first_name: input.first_name.trim(),
    last_name: input.last_name.trim(),
    date_of_birth: input.date_of_birth,
    gender: input.gender,
    phone: input.phone.trim(),
    email: input.email.trim() || null,
    address: input.address.trim() || null,
    registered_at: today,
  };

  const nextDb: MediTraceDatabase = {
    ...db,
    users: [...db.users, newUser],
    patients: [...db.patients, newPatient],
    counters: {
      ...db.counters,
      patient: nextPid,
      user: nextUid,
    },
  };

  return { db: nextDb, patient: newPatient, tempPassword };
}

export function bookAppointmentRecord(
  db: MediTraceDatabase,
  input: {
    patient_id: number;
    physician_id: number;
    booked_by: number | null;
    appointment_date: string;
    start_time: string;
    reason: string;
    booking_source: BookingSource;
    initialStatus?: AppointmentStatus;
  }
): { db: MediTraceDatabase; appointment: Appointment } {
  const conflict = db.appointments.some(
    (a) =>
      a.physician_id === input.physician_id &&
      a.appointment_date === input.appointment_date &&
      a.start_time === input.start_time &&
      a.status !== 'Cancelled'
  );
  if (conflict) {
    throw new Error('This physician is already booked for that date and time slot.');
  }

  const nextAid = db.counters.appointment + 1;
  const today = new Date().toISOString().slice(0, 10);
  const newAppt: Appointment = {
    appointment_id: nextAid,
    patient_id: input.patient_id,
    physician_id: input.physician_id,
    booked_by: input.booked_by,
    appointment_date: input.appointment_date,
    start_time: input.start_time,
    status: input.initialStatus ?? (input.booking_source === 'Walk-in' ? 'Checked-In' : 'Scheduled'),
    reason: input.reason.trim() || null,
    diagnosis: null,
    booking_source: input.booking_source,
    created_at: today,
  };

  return {
    db: {
      ...db,
      appointments: [newAppt, ...db.appointments],
      counters: { ...db.counters, appointment: nextAid },
    },
    appointment: newAppt,
  };
}

export function createTestOrderRecord(
  db: MediTraceDatabase,
  input: {
    appointment_id: number;
    test_type_id: number;
    clinical_note: string;
  }
): MediTraceDatabase {
  const appt = db.appointments.find((a) => a.appointment_id === input.appointment_id);
  if (!appt) throw new Error('Selected visit does not exist.');

  const duplicate = db.orders.some(
    (o) => o.appointment_id === input.appointment_id && o.test_type_id === input.test_type_id
  );
  if (duplicate) {
    throw new Error('This test is already ordered for this visit.');
  }

  const nextOid = db.counters.order + 1;
  const nextSid = db.counters.sample + 1;
  const today = new Date().toISOString().slice(0, 10);

  const newOrder = {
    order_id: nextOid,
    order_ref: padRef('ORD', nextOid),
    appointment_id: appt.appointment_id,
    physician_id: appt.physician_id,
    test_type_id: input.test_type_id,
    ordered_at: today,
    status: 'Ordered' as const,
    clinical_note: input.clinical_note.trim() || null,
  };

  const newSample = {
    sample_id: nextSid,
    barcode: padRef('SMP', nextSid),
    order_id: nextOid,
    collected_by: null,
    collected_at: null,
    status: 'Pending Collection' as const,
    remarks: null,
  };

  return {
    ...db,
    orders: [newOrder, ...db.orders],
    samples: [newSample, ...db.samples],
    counters: {
      ...db.counters,
      order: nextOid,
      sample: nextSid,
    },
  };
}

export function updateSampleStatusRecord(
  db: MediTraceDatabase,
  sampleId: number,
  status: SampleStatus,
  userId: number
): MediTraceDatabase {
  const sample = db.samples.find((s) => s.sample_id === sampleId);
  if (!sample) throw new Error('Sample not found.');
  if (sample.status === 'Completed') {
    throw new Error('A completed sample cannot be changed.');
  }

  const nowStamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const orderStatusMap: Record<SampleStatus, 'Ordered' | 'Sample Collected' | 'In Progress' | 'Completed'> = {
    'Pending Collection': 'Ordered',
    Collected: 'Sample Collected',
    'In Progress': 'In Progress',
    Completed: 'Completed',
    Rejected: 'Ordered',
  };

  return {
    ...db,
    samples: db.samples.map((s) =>
      s.sample_id === sampleId
        ? {
            ...s,
            status,
            collected_by: s.collected_by ?? userId,
            collected_at:
              status === 'Collected' && !s.collected_at ? nowStamp : s.collected_at,
          }
        : s
    ),
    orders: db.orders.map((o) =>
      o.order_id === sample.order_id
        ? { ...o, status: orderStatusMap[status] }
        : o
    ),
  };
}

export function enterLabResultRecord(
  db: MediTraceDatabase,
  input: {
    order_id: number;
    result_value: string;
    flag: ResultFlag;
    remarks: string;
    entered_by: number;
  }
): MediTraceDatabase {
  const sample = db.samples.find((s) => s.order_id === input.order_id);
  if (!sample || sample.status === 'Pending Collection' || sample.status === 'Rejected') {
    throw new Error('Cannot record a result: the sample has not been collected.');
  }
  const existing = db.results.find((r) => r.order_id === input.order_id);
  if (existing) {
    throw new Error('A result has already been entered for this test order.');
  }

  const nextRid = db.counters.result + 1;
  const nowStamp = new Date().toISOString().slice(0, 16).replace('T', ' ');

  return {
    ...db,
    results: [
      {
        result_id: nextRid,
        order_id: input.order_id,
        result_value: input.result_value.trim(),
        flag: input.flag,
        remarks: input.remarks.trim() || null,
        entered_by: input.entered_by,
        entered_at: nowStamp,
      },
      ...db.results,
    ],
    samples: db.samples.map((s) =>
      s.order_id === input.order_id ? { ...s, status: 'Completed' } : s
    ),
    orders: db.orders.map((o) =>
      o.order_id === input.order_id ? { ...o, status: 'Completed' } : o
    ),
    counters: { ...db.counters, result: nextRid },
  };
}

export function createStaffAccountRecord(
  db: MediTraceDatabase,
  input: {
    full_name: string;
    username: string;
    password: string;
    role: StaffRole;
    specialization?: string;
    phone?: string;
  }
): MediTraceDatabase {
  const exists = db.users.some(
    (u) => u.username.toLowerCase() === input.username.trim().toLowerCase()
  );
  if (exists) {
    throw new Error('That username is already taken.');
  }

  const nextUid = db.counters.user + 1;
  const today = new Date().toISOString().slice(0, 10);

  const newUser = {
    user_id: nextUid,
    username: input.username.trim(),
    password: input.password,
    full_name: input.full_name.trim(),
    role: input.role,
    is_active: true,
    created_at: today,
  };

  let nextPhysicians = db.physicians;
  let nextPid = db.counters.physician;
  let nextAvailability = db.availability;

  if (input.role === 'Physician') {
    nextPid += 1;
    nextPhysicians = [
      ...db.physicians,
      {
        physician_id: nextPid,
        user_id: nextUid,
        full_name: input.full_name.trim(),
        specialization: input.specialization?.trim() || 'General Medicine',
        phone: input.phone?.trim() || null,
        consultation_fee: 1500,
        is_active: true,
      },
    ];
    // Default Mon/Wed/Fri morning schedule for new physician
    nextAvailability = [
      ...db.availability,
      { availability_id: db.availability.length + 1, physician_id: nextPid, day_of_week: 1, start_time: '09:00', end_time: '13:00' },
      { availability_id: db.availability.length + 2, physician_id: nextPid, day_of_week: 3, start_time: '09:00', end_time: '13:00' },
    ];
  }

  return {
    ...db,
    users: [...db.users, newUser],
    physicians: nextPhysicians,
    availability: nextAvailability,
    counters: {
      ...db.counters,
      user: nextUid,
      physician: nextPid,
    },
  };
}

export function exportRowsToExcelCsv(
  filename: string,
  headers: string[],
  rows: (string | number | null | undefined)[][]
): void {
  const escape = (val: string | number | null | undefined) => {
    const str = val == null ? '' : String(val);
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvLines = [
    headers.map(escape).join(','),
    ...rows.map((row) => row.map(escape).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
