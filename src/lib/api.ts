import type {
  AppointmentStatus,
  BookingSource,
  Gender,
  MediTraceDatabase,
  ResultFlag,
  SampleStatus,
  StaffRole,
  UserAccount,
} from '../types/meditrace';

let inMemoryToken: string | null = null;

export function setInMemoryAuthToken(token: string | null) {
  inMemoryToken = token;
}

function getBearerToken(): string {
  if (inMemoryToken) return inMemoryToken;
  throw new Error('Authentication required. Please sign in.');
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getBearerToken();
  const res = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function loginApi(
  identifier: string,
  password: string,
  portalType: 'staff' | 'patient'
) {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password, portalType }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Login failed (${res.status})`);
  }
  setInMemoryAuthToken(data.token);
  return { user: data.user as UserAccount, db: data.db as MediTraceDatabase };
}

export async function registerPatientPublicApi(payload: {
  first_name: string;
  last_name: string;
  date_of_birth: string;
  gender: Gender;
  phone: string;
  email?: string;
  address?: string;
  password: string;
}) {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Registration failed (${res.status})`);
  }
  setInMemoryAuthToken(data.token);
  return {
    user: data.user as UserAccount,
    patient: data.patient as { patient_id: number },
    db: data.db as MediTraceDatabase,
  };
}

export async function fetchBootstrapApi() {
  return apiRequest<{ user: UserAccount; db: MediTraceDatabase }>('/api/bootstrap');
}

export async function createPatientApi(payload: {
  first_name: string;
  last_name: string;
  date_of_birth: string;
  gender: Gender;
  phone: string;
  email?: string;
  address?: string;
}) {
  return apiRequest<{ patient: { patient_id: number }; db: MediTraceDatabase }>('/api/patients', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function bookAppointmentApi(payload: {
  patient_id: number;
  physician_id: number;
  appointment_date: string;
  start_time: string;
  reason?: string;
  booking_source: BookingSource;
  initialStatus?: AppointmentStatus;
}) {
  return apiRequest<{ db: MediTraceDatabase }>('/api/appointments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateAppointmentApi(
  appointmentId: number,
  payload: {
    status?: AppointmentStatus;
    appointment_date?: string;
    start_time?: string;
    physician_id?: number;
    reason?: string | null;
    diagnosis?: string | null;
  }
) {
  return apiRequest<{ db: MediTraceDatabase }>(`/api/appointments/${appointmentId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function createTestOrderApi(payload: {
  appointment_id: number;
  test_type_id: number;
  clinical_note?: string;
}) {
  return apiRequest<{ db: MediTraceDatabase }>('/api/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateSampleStatusApi(sampleId: number, status: SampleStatus) {
  return apiRequest<{ db: MediTraceDatabase }>(`/api/samples/${sampleId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export async function enterLabResultApi(payload: {
  order_id: number;
  result_value: string;
  flag: ResultFlag;
  remarks?: string;
}) {
  return apiRequest<{ db: MediTraceDatabase }>('/api/results', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function createStaffAccountApi(payload: {
  full_name: string;
  username: string;
  email?: string;
  password: string;
  role: StaffRole;
  specialization?: string;
  phone?: string;
}) {
  return apiRequest<{ db: MediTraceDatabase }>('/api/staff', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function toggleStaffActiveApi(userId: number) {
  return apiRequest<{ db: MediTraceDatabase }>(`/api/staff/${userId}/toggle`, {
    method: 'PATCH',
  });
}

export async function togglePhysicianActiveApi(physicianId: number) {
  return apiRequest<{ db: MediTraceDatabase }>(`/api/physicians/${physicianId}/toggle`, {
    method: 'PATCH',
  });
}
