export type StaffRole = 'Administrator' | 'Receptionist' | 'Physician' | 'LabTechnician';
export type UserRole = StaffRole | 'Patient';
export type Gender = 'Male' | 'Female' | 'Other';
export type AppointmentStatus = 'Scheduled' | 'Checked-In' | 'Completed' | 'Cancelled' | 'No-Show';
export type BookingSource = 'Call' | 'Walk-in' | 'Online';
export type OrderStatus = 'Ordered' | 'Sample Collected' | 'In Progress' | 'Completed' | 'Cancelled';
export type SampleStatus = 'Pending Collection' | 'Collected' | 'In Progress' | 'Completed' | 'Rejected';
export type ResultFlag = 'Normal' | 'Low' | 'High' | 'Abnormal';
export type SampleType = 'Blood' | 'Urine' | 'Stool' | 'Swab' | 'Other';

export interface UserAccount {
  user_id: number;
  uid?: string | null;
  email?: string | null;
  username: string;
  password?: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface Patient {
  patient_id: number;
  user_id: number | null;
  first_name: string;
  last_name: string;
  date_of_birth: string;
  gender: Gender;
  phone: string;
  email: string | null;
  address: string | null;
  registered_at: string;
}

export interface Physician {
  physician_id: number;
  user_id: number | null;
  full_name: string;
  specialization: string;
  phone: string | null;
  consultation_fee?: number;
  is_active: boolean;
}

export interface PhysicianAvailability {
  availability_id: number;
  physician_id: number;
  day_of_week: number; // 1 = Monday ... 7 = Sunday
  start_time: string;  // HH:MM
  end_time: string;    // HH:MM
}

export interface Appointment {
  appointment_id: number;
  patient_id: number;
  physician_id: number;
  booked_by: number | null;
  appointment_date: string; // YYYY-MM-DD
  start_time: string;       // HH:MM
  status: AppointmentStatus;
  reason: string | null;
  diagnosis: string | null;
  booking_source: BookingSource;
  created_at: string;
}

export interface TestType {
  test_type_id: number;
  test_name: string;
  sample_type: SampleType;
  unit: string | null;
  reference_range: string | null;
  price: number;
  turnaround_hrs: number;
}

export interface TestOrder {
  order_id: number;
  order_ref: string;
  appointment_id: number;
  physician_id: number;
  test_type_id: number;
  ordered_at: string;
  status: OrderStatus;
  clinical_note: string | null;
}

export interface Sample {
  sample_id: number;
  barcode: string;
  order_id: number;
  collected_by: number | null;
  collected_at: string | null;
  status: SampleStatus;
  remarks: string | null;
}

export interface LabResult {
  result_id: number;
  order_id: number;
  result_value: string;
  flag: ResultFlag;
  remarks: string | null;
  entered_by: number | null;
  entered_at: string;
}

export interface MediTraceDatabase {
  users: UserAccount[];
  patients: Patient[];
  physicians: Physician[];
  availability: PhysicianAvailability[];
  appointments: Appointment[];
  testTypes: TestType[];
  orders: TestOrder[];
  samples: Sample[];
  results: LabResult[];
  counters: {
    user: number;
    patient: number;
    physician: number;
    appointment: number;
    order: number;
    sample: number;
    result: number;
  };
}

export type DashboardSection = 'home' | 'patients' | 'laboratory' | 'reports' | 'staff';
export type PatientSubTab = 'register' | 'appointments' | 'directory';
export type LabSubTab = 'tests' | 'samples' | 'results';
export type ReportSubTab = 'patient' | 'lab' | 'revenue';
export type StaffSubTab = 'doctors' | 'accounts' | 'roles';
