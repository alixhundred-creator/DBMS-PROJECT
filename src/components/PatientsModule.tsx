import React, { useMemo, useState } from 'react';
import {
  CalendarPlus,
  History,
  KeyRound,
  PhoneCall,
  Search,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  AppointmentStatus,
  BookingSource,
  Gender,
  MediTraceDatabase,
  Patient,
  PatientSubTab,
  StaffRole,
  UserAccount,
} from '../types/meditrace';
import {
  bookAppointmentRecord,
  exportRowsToExcelCsv,
  randomTempPassword,
  registerPatientRecord,
} from '../data/meditraceStore';
import { StatusLabel } from './StatusText';

interface PatientsModuleProps {
  db: MediTraceDatabase;
  user: UserAccount;
  activeSubTab: PatientSubTab;
  onChangeSubTab: (tab: PatientSubTab) => void;
  onUpdateDb: (nextDb: MediTraceDatabase) => void;
}

export const PatientsModule: React.FC<PatientsModuleProps> = ({
  db,
  user,
  activeSubTab,
  onChangeSubTab,
  onUpdateDb,
}) => {
  const role = user.role as StaffRole;
  const physicianRecord = db.physicians.find((p) => p.user_id === user.user_id);

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState<Gender>('Male');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');

  const [bookingMode, setBookingMode] = useState<'Call' | 'Walk-in'>('Call');
  const [apptPatientId, setApptPatientId] = useState('');
  const [apptDoctorId, setApptDoctorId] = useState('');
  const [apptDate, setApptDate] = useState(new Date().toISOString().slice(0, 10));
  const [apptTime, setApptTime] = useState(() => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = now.getMinutes() >= 30 ? '30' : '00';
    return `${hh}:${mm}`;
  });
  const [apptReason, setApptReason] = useState('');

  const [editingApptId, setEditingApptId] = useState<number | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editDoctorId, setEditDoctorId] = useState('');
  const [editReason, setEditReason] = useState('');
  const [editDiagnosis, setEditDiagnosis] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [showAll, setShowAll] = useState(true);
  const [selectedHistoryPatient, setSelectedHistoryPatient] = useState<Patient | null>(null);

  const filteredPatients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q && !showAll) return [];
    if (!q) return db.patients;
    return db.patients.filter(
      (p) =>
        String(p.patient_id) === q ||
        `${p.first_name} ${p.last_name}`.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q)
    );
  }, [db.patients, searchQuery, showAll]);

  const visibleAppointments = useMemo(() => {
    return db.appointments
      .filter((a) =>
        role === 'Physician' && physicianRecord
          ? a.physician_id === physicianRecord.physician_id
          : true
      )
      .sort((a, b) =>
        b.appointment_date !== a.appointment_date
          ? b.appointment_date.localeCompare(a.appointment_date)
          : a.start_time.localeCompare(b.start_time)
      );
  }, [db.appointments, role, physicianRecord]);

  const handleRegisterPatient = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { db: nextDb, patient, tempPassword } = registerPatientRecord(db, {
        first_name: first,
        last_name: last,
        date_of_birth: dob,
        gender,
        phone,
        email,
        address,
      });
      onUpdateDb(nextDb);
      setFirst('');
      setLast('');
      setDob('');
      setPhone('');
      setEmail('');
      setAddress('');
      setApptPatientId(String(patient.patient_id));
      setFeedback({
        type: 'ok',
        text: `Patient registered. Patient ID: #${patient.patient_id} · Portal password: ${tempPassword}`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to register patient.',
      });
    }
  };

  const handleSwitchBookingMode = (mode: 'Call' | 'Walk-in') => {
    setBookingMode(mode);
    if (mode === 'Walk-in') {
      const now = new Date();
      setApptDate(now.toISOString().slice(0, 10));
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = now.getMinutes() >= 30 ? '30' : '00';
      setApptTime(`${hh}:${mm}`);
    }
  };

  const handleBookAppointment = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const pid = Number(apptPatientId);
      const docId = Number(apptDoctorId);
      if (!pid || !docId) throw new Error('Please choose both a patient and a doctor.');

      const source: BookingSource = bookingMode === 'Walk-in' ? 'Walk-in' : 'Call';
      const { db: nextDb } = bookAppointmentRecord(db, {
        patient_id: pid,
        physician_id: docId,
        booked_by: user.user_id,
        appointment_date: apptDate,
        start_time: apptTime,
        reason: apptReason,
        booking_source: source,
        initialStatus: source === 'Walk-in' ? 'Checked-In' : 'Scheduled',
      });
      onUpdateDb(nextDb);
      setApptReason('');
      setFeedback({
        type: 'ok',
        text:
          source === 'Walk-in'
            ? 'Walk-in appointment registered and marked Checked-In.'
            : 'Phone appointment scheduled successfully.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to book appointment.',
      });
    }
  };

  const handleStatusChange = (appointmentId: number, status: AppointmentStatus) => {
    onUpdateDb({
      ...db,
      appointments: db.appointments.map((a) =>
        a.appointment_id === appointmentId ? { ...a, status } : a
      ),
    });
    setFeedback({ type: 'ok', text: `Appointment #${appointmentId} marked ${status}.` });
  };

  const startEditAppointment = (apptId: number) => {
    const a = db.appointments.find((x) => x.appointment_id === apptId);
    if (!a) return;
    setEditingApptId(apptId);
    setEditDate(a.appointment_date);
    setEditTime(a.start_time);
    setEditDoctorId(String(a.physician_id));
    setEditReason(a.reason ?? '');
    setEditDiagnosis(a.diagnosis ?? '');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingApptId) return;
    onUpdateDb({
      ...db,
      appointments: db.appointments.map((a) => {
        if (a.appointment_id !== editingApptId) return a;
        return {
          ...a,
          appointment_date:
            role === 'Receptionist' || role === 'Administrator' ? editDate : a.appointment_date,
          start_time:
            role === 'Receptionist' || role === 'Administrator' ? editTime : a.start_time,
          physician_id:
            (role === 'Receptionist' || role === 'Administrator') && editDoctorId
              ? Number(editDoctorId)
              : a.physician_id,
          reason:
            role === 'Receptionist' || role === 'Administrator'
              ? editReason.trim() || null
              : a.reason,
          diagnosis:
            role === 'Physician' || role === 'Administrator'
              ? editDiagnosis.trim() || null
              : a.diagnosis,
        };
      }),
    });
    setEditingApptId(null);
    setFeedback({ type: 'ok', text: 'Appointment details saved.' });
  };

  const handleResetPortalPassword = (patient: Patient) => {
    const temp = randomTempPassword();
    if (patient.user_id) {
      onUpdateDb({
        ...db,
        users: db.users.map((u) =>
          u.user_id === patient.user_id ? { ...u, password: temp } : u
        ),
      });
    } else {
      const nextUid = db.counters.user + 1;
      onUpdateDb({
        ...db,
        users: [
          ...db.users,
          {
            user_id: nextUid,
            username: String(patient.patient_id),
            password: temp,
            full_name: `${patient.first_name} ${patient.last_name}`,
            role: 'Patient',
            is_active: true,
            created_at: new Date().toISOString().slice(0, 10),
          },
        ],
        patients: db.patients.map((p) =>
          p.patient_id === patient.patient_id ? { ...p, user_id: nextUid } : p
        ),
        counters: { ...db.counters, user: nextUid },
      });
    }
    setFeedback({
      type: 'ok',
      text: `Portal password for #${patient.patient_id} (${patient.first_name} ${patient.last_name}) reset to: ${temp}`,
    });
  };

  const patientHistoryRows = useMemo(() => {
    if (!selectedHistoryPatient) return [];
    const appts = db.appointments
      .filter((a) => a.patient_id === selectedHistoryPatient.patient_id)
      .sort((a, b) => b.appointment_date.localeCompare(a.appointment_date));

    const rows: {
      key: string;
      date: string;
      time: string;
      physician: string;
      visitStatus: string;
      source: string;
      diagnosis: string;
      orderRef: string;
      testName: string;
      testStatus: string;
      resultValue: string;
      flag: string;
    }[] = [];

    for (const a of appts) {
      const doc = db.physicians.find((d) => d.physician_id === a.physician_id);
      const visitOrders = db.orders.filter((o) => o.appointment_id === a.appointment_id);
      if (visitOrders.length === 0) {
        rows.push({
          key: `a-${a.appointment_id}`,
          date: a.appointment_date,
          time: a.start_time,
          physician: doc?.full_name ?? '—',
          visitStatus: a.status,
          source: a.booking_source,
          diagnosis: a.diagnosis ?? '—',
          orderRef: '—',
          testName: 'No lab test ordered',
          testStatus: '—',
          resultValue: '—',
          flag: '—',
        });
      } else {
        for (const o of visitOrders) {
          const tt = db.testTypes.find((t) => t.test_type_id === o.test_type_id);
          const res = db.results.find((r) => r.order_id === o.order_id);
          rows.push({
            key: `o-${o.order_id}`,
            date: a.appointment_date,
            time: a.start_time,
            physician: doc?.full_name ?? '—',
            visitStatus: a.status,
            source: a.booking_source,
            diagnosis: a.diagnosis ?? '—',
            orderRef: o.order_ref,
            testName: tt?.test_name ?? '—',
            testStatus: o.status,
            resultValue: res
              ? `${res.result_value}${tt?.unit ? ` ${tt.unit}` : ''}`
              : 'Pending',
            flag: res?.flag ?? '—',
          });
        }
      }
    }
    return rows;
  }, [selectedHistoryPatient, db]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pt-1">
        <div>
          <h1 className="text-3xl font-light text-[#14181F] tracking-tight">Patients</h1>
          <p className="text-sm text-[#526071] mt-0.5">
            Register patients, schedule call or walk-in appointments, and inspect patient history
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-[#DCE4EE] rounded-full">
          <button
            type="button"
            onClick={() => onChangeSubTab('register')}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
              activeSubTab === 'register'
                ? 'bg-[#14181F] text-white'
                : 'text-[#526071] hover:text-[#14181F]'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Register Patient</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeSubTab('appointments')}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
              activeSubTab === 'appointments'
                ? 'bg-[#14181F] text-white'
                : 'text-[#526071] hover:text-[#14181F]'
            }`}
          >
            <CalendarPlus className="w-3.5 h-3.5" />
            <span>Appointments</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeSubTab('directory')}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
              activeSubTab === 'directory'
                ? 'bg-[#14181F] text-white'
                : 'text-[#526071] hover:text-[#14181F]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Directory &amp; History</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border text-sm font-medium flex items-center justify-between gap-4 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* SUB-TAB 1: REGISTER PATIENT */}
      {activeSubTab === 'register' && (
        <section className="surface-card p-6 space-y-5">
          <div>
            <h2 className="text-base font-bold text-[#14181F]">Register Patient</h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Generates a permanent Patient ID and temporary portal password automatically.
            </p>
          </div>

          <form onSubmit={handleRegisterPatient} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">First Name</label>
              <input value={first} onChange={(e) => setFirst(e.target.value)} required className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F]" />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Last Name</label>
              <input value={last} onChange={(e) => setLast(e.target.value)} required className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F]" />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Date of Birth</label>
              <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} required className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F]" />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Gender</label>
              <select value={gender} onChange={(e) => setGender(e.target.value as Gender)} className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-white">
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Phone</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="03xx-xxxxxxx" required className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F]" />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Optional" className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F]" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Address</label>
              <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street, Area, City" className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F]" />
            </div>
            <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => onChangeSubTab('appointments')}
                className="text-xs font-semibold text-[#4E69D6] hover:underline cursor-pointer"
              >
                Already registered? Go to Appointments &rarr;
              </button>
              <button
                type="submit"
                className="px-6 py-2.5 text-sm font-semibold text-white bg-[#14181F] hover:bg-[#262D38] rounded-full cursor-pointer"
              >
                Register Patient
              </button>
            </div>
          </form>
        </section>
      )}

      {/* SUB-TAB 2: APPOINTMENTS (CALL vs WALK-IN) */}
      {activeSubTab === 'appointments' && (
        <div className="space-y-6">
          {(role === 'Administrator' || role === 'Receptionist') && (
            <section className="surface-card p-6 space-y-5">
              <div>
                <h2 className="text-base font-bold text-[#14181F]">Book Appointment</h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Choose whether the patient is booking over a phone call or is physically present right now as a walk-in.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <button
                  type="button"
                  onClick={() => handleSwitchBookingMode('Call')}
                  className={`flex items-start gap-3.5 p-4 rounded-2xl border text-left transition-colors cursor-pointer ${
                    bookingMode === 'Call'
                      ? 'border-[#14181F] bg-[#7B93F0]/12'
                      : 'border-[#DCE4EE] bg-[#F8FAFC] hover:border-[#14181F]/40'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                      bookingMode === 'Call'
                        ? 'bg-[#14181F] text-white'
                        : 'bg-white border border-[#DCE4EE] text-[#526071]'
                    }`}
                  >
                    <PhoneCall className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#14181F]">
                      Appointment via Call
                    </p>
                    <p className="text-xs text-[#526071] mt-0.5">
                      Patient is calling by phone to schedule an upcoming date and slot.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSwitchBookingMode('Walk-in')}
                  className={`flex items-start gap-3.5 p-4 rounded-2xl border text-left transition-colors cursor-pointer ${
                    bookingMode === 'Walk-in'
                      ? 'border-[#14181F] bg-[#D96B43]/12'
                      : 'border-[#DCE4EE] bg-[#F8FAFC] hover:border-[#14181F]/40'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                      bookingMode === 'Walk-in'
                        ? 'bg-[#D96B43] text-white'
                        : 'bg-white border border-[#DCE4EE] text-[#526071]'
                    }`}
                  >
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#14181F]">
                      Walk-in Patient (Here Now)
                    </p>
                    <p className="text-xs text-[#526071] mt-0.5">
                      Patient is physically here at reception right now (auto Checked-In).
                    </p>
                  </div>
                </button>
              </div>

              <form onSubmit={handleBookAppointment} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Patient</label>
                  <select
                    value={apptPatientId}
                    onChange={(e) => setApptPatientId(e.target.value)}
                    required
                    className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-white"
                  >
                    <option value="">Choose patient...</option>
                    {db.patients.map((p) => (
                      <option key={p.patient_id} value={p.patient_id}>
                        #{p.patient_id} · {p.first_name} {p.last_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Doctor</label>
                  <select
                    value={apptDoctorId}
                    onChange={(e) => setApptDoctorId(e.target.value)}
                    required
                    className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-white"
                  >
                    <option value="">Choose physician...</option>
                    {db.physicians
                      .filter((d) => d.is_active)
                      .map((d) => (
                        <option key={d.physician_id} value={d.physician_id}>
                          {d.full_name} ({d.specialization})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Date</label>
                  <input
                    type="date"
                    value={apptDate}
                    onChange={(e) => setApptDate(e.target.value)}
                    required
                    className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Time</label>
                  <input
                    type="time"
                    value={apptTime}
                    onChange={(e) => setApptTime(e.target.value)}
                    required
                    className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Reason</label>
                  <input
                    value={apptReason}
                    onChange={(e) => setApptReason(e.target.value)}
                    placeholder="Symptoms / visit reason"
                    className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F]"
                  />
                </div>

                <div className="sm:col-span-2 lg:col-span-5 flex justify-end">
                  <button
                    type="submit"
                    className={`px-6 py-2.5 text-sm font-semibold text-white rounded-full cursor-pointer ${
                      bookingMode === 'Walk-in'
                        ? 'bg-[#D96B43] hover:bg-[#C4552D]'
                        : 'bg-[#14181F] hover:bg-[#262D38]'
                    }`}
                  >
                    {bookingMode === 'Walk-in'
                      ? 'Register Walk-in Appointment'
                      : 'Book Call Appointment'}
                  </button>
                </div>
              </form>
            </section>
          )}

          <section className="surface-card p-6">
            <h2 className="text-base font-bold text-[#14181F] mb-4">Appointments Schedule</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5ECF4] text-[11px] uppercase text-[#64748B]">
                    <th className="py-2.5 px-3">ID</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Time</th>
                    <th className="py-2.5 px-3">Patient</th>
                    <th className="py-2.5 px-3">Physician</th>
                    <th className="py-2.5 px-3">Source</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Diagnosis</th>
                    <th className="py-2.5 px-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {visibleAppointments.map((a) => {
                    const pat = db.patients.find((p) => p.patient_id === a.patient_id);
                    const doc = db.physicians.find((d) => d.physician_id === a.physician_id);
                    const isEditing = editingApptId === a.appointment_id;
                    return (
                      <React.Fragment key={a.appointment_id}>
                        <tr className="hover:bg-[#F8FAFC]">
                          <td className="py-2.5 px-3 font-mono-tabular text-[#64748B]">
                            #{a.appointment_id}
                          </td>
                          <td className="py-2.5 px-3 font-mono-tabular whitespace-nowrap">
                            {a.appointment_date}
                          </td>
                          <td className="py-2.5 px-3 font-mono-tabular whitespace-nowrap">
                            {a.start_time}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-[#14181F] whitespace-nowrap">
                            {pat ? `${pat.first_name} ${pat.last_name}` : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-[#526071] whitespace-nowrap">
                            {doc?.full_name ?? '—'}
                          </td>
                          <td className="py-2.5 px-3 text-xs font-medium text-[#526071]">
                            {a.booking_source}
                          </td>
                          <td className="py-2.5 px-3">
                            <StatusLabel value={a.status} />
                          </td>
                          <td className="py-2.5 px-3 text-xs text-[#526071] max-w-[200px] truncate">
                            {a.diagnosis ?? a.reason ?? '—'}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex flex-wrap gap-1.5">
                              {(['Checked-In', 'Completed', 'Cancelled', 'No-Show'] as AppointmentStatus[]).map(
                                (st) => (
                                  <button
                                    key={st}
                                    type="button"
                                    onClick={() => handleStatusChange(a.appointment_id, st)}
                                    className="px-2.5 py-1 text-[11px] font-medium border border-[#DCE4EE] rounded-full hover:border-[#14181F] text-[#526071] hover:text-[#14181F] cursor-pointer whitespace-nowrap"
                                  >
                                    {st === 'Checked-In' ? 'Check-in' : st}
                                  </button>
                                )
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  isEditing
                                    ? setEditingApptId(null)
                                    : startEditAppointment(a.appointment_id)
                                }
                                className="px-2.5 py-1 text-[11px] font-semibold bg-[#14181F] text-white rounded-full cursor-pointer"
                              >
                                {isEditing ? 'Close' : 'Edit'}
                              </button>
                            </div>
                          </td>
                        </tr>
                        {isEditing && (
                          <tr className="bg-[#F8FAFC]">
                            <td colSpan={9} className="p-4">
                              <form
                                onSubmit={handleSaveEdit}
                                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
                              >
                                {(role === 'Receptionist' || role === 'Administrator') && (
                                  <>
                                    <div>
                                      <label className="block text-[11px] font-semibold uppercase text-[#64748B] mb-1">
                                        Date
                                      </label>
                                      <input
                                        type="date"
                                        value={editDate}
                                        onChange={(e) => setEditDate(e.target.value)}
                                        className="w-full px-3 py-1.5 text-xs border border-[#D4DDE8] rounded-xl bg-white"
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-[11px] font-semibold uppercase text-[#64748B] mb-1">
                                        Time
                                      </label>
                                      <input
                                        type="time"
                                        value={editTime}
                                        onChange={(e) => setEditTime(e.target.value)}
                                        className="w-full px-3 py-1.5 text-xs border border-[#D4DDE8] rounded-xl bg-white"
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-[11px] font-semibold uppercase text-[#64748B] mb-1">
                                        Physician
                                      </label>
                                      <select
                                        value={editDoctorId}
                                        onChange={(e) => setEditDoctorId(e.target.value)}
                                        className="w-full px-3 py-1.5 text-xs border border-[#D4DDE8] rounded-xl bg-white"
                                      >
                                        {db.physicians.map((d) => (
                                          <option key={d.physician_id} value={d.physician_id}>
                                            {d.full_name}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                    <div>
                                      <label className="block text-[11px] font-semibold uppercase text-[#64748B] mb-1">
                                        Reason
                                      </label>
                                      <input
                                        value={editReason}
                                        onChange={(e) => setEditReason(e.target.value)}
                                        className="w-full px-3 py-1.5 text-xs border border-[#D4DDE8] rounded-xl bg-white"
                                      />
                                    </div>
                                  </>
                                )}
                                {(role === 'Physician' || role === 'Administrator') && (
                                  <div className="sm:col-span-2 lg:col-span-3">
                                    <label className="block text-[11px] font-semibold uppercase text-[#64748B] mb-1">
                                      Clinical Diagnosis
                                    </label>
                                    <input
                                      value={editDiagnosis}
                                      onChange={(e) => setEditDiagnosis(e.target.value)}
                                      placeholder="Enter physician diagnosis..."
                                      className="w-full px-3 py-1.5 text-xs border border-[#D4DDE8] rounded-xl bg-white"
                                    />
                                  </div>
                                )}
                                <div className="flex gap-2">
                                  <button
                                    type="submit"
                                    className="px-4 py-1.5 text-xs font-semibold text-white bg-[#14181F] hover:bg-[#262D38] rounded-full cursor-pointer"
                                  >
                                    Save Changes
                                  </button>
                                </div>
                              </form>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* SUB-TAB 3: DIRECTORY & PATIENT HISTORY ATTRIBUTE */}
      {activeSubTab === 'directory' && (
        <div className="space-y-6">
          <section className="surface-card p-6 space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="flex-1 min-w-[240px] max-w-md">
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">
                  Search Patient (ID, Name, or Phone)
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-[#8492A6] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setShowAll(true);
                    }}
                    placeholder="e.g. 1, Ali Khan, or 0311..."
                    className="w-full pl-10 pr-4 py-2 text-sm border border-[#D4DDE8] rounded-full bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F]"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setShowAll(true);
                }}
                className="px-4 py-2 text-xs font-semibold text-[#14181F] border border-[#D4DDE8] rounded-full hover:border-[#14181F] cursor-pointer"
              >
                Show All ({db.patients.length})
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5ECF4] text-[11px] uppercase text-[#64748B]">
                    <th className="py-2.5 px-3">ID</th>
                    <th className="py-2.5 px-3">Patient Name</th>
                    <th className="py-2.5 px-3">DOB</th>
                    <th className="py-2.5 px-3">Gender</th>
                    <th className="py-2.5 px-3">Phone</th>
                    <th className="py-2.5 px-3">Patient History</th>
                    <th className="py-2.5 px-3">Portal Access</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {filteredPatients.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-[#64748B]">
                        No patients match your search.
                      </td>
                    </tr>
                  ) : (
                    filteredPatients.map((p) => {
                      const visitCount = db.appointments.filter(
                        (a) => a.patient_id === p.patient_id
                      ).length;
                      const isSelected = selectedHistoryPatient?.patient_id === p.patient_id;
                      return (
                        <tr
                          key={p.patient_id}
                          className={`hover:bg-[#F8FAFC] ${isSelected ? 'bg-[#7B93F0]/10' : ''}`}
                        >
                          <td className="py-2.5 px-3 font-mono-tabular font-semibold text-[#526071]">
                            #{p.patient_id}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-[#14181F]">
                            {p.first_name} {p.last_name}
                          </td>
                          <td className="py-2.5 px-3 font-mono-tabular text-[#526071]">
                            {p.date_of_birth}
                          </td>
                          <td className="py-2.5 px-3 text-[#526071]">{p.gender}</td>
                          <td className="py-2.5 px-3 font-mono-tabular text-[#526071]">
                            {p.phone}
                          </td>
                          <td className="py-2.5 px-3">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedHistoryPatient(isSelected ? null : p)
                              }
                              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full cursor-pointer whitespace-nowrap ${
                                isSelected
                                  ? 'bg-[#14181F] text-white'
                                  : 'bg-[#7B93F0]/15 text-[#4E69D6] hover:bg-[#7B93F0]/25'
                              }`}
                            >
                              <History className="w-3.5 h-3.5" />
                              <span>
                                {isSelected
                                  ? 'Hide History'
                                  : `View History (${visitCount})`}
                              </span>
                            </button>
                          </td>
                          <td className="py-2.5 px-3">
                            {(role === 'Administrator' || role === 'Receptionist') && (
                              <button
                                type="button"
                                onClick={() => handleResetPortalPassword(p)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#14181F] border border-[#D4DDE8] rounded-full hover:border-[#14181F] cursor-pointer whitespace-nowrap"
                              >
                                <KeyRound className="w-3 h-3" />
                                <span>Reset Portal Password</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {selectedHistoryPatient && (
            <section className="surface-card p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5ECF4] pb-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#5B76E8]">
                    Patient History Record
                  </p>
                  <h2 className="text-2xl font-light text-[#14181F] mt-0.5">
                    {selectedHistoryPatient.first_name} {selectedHistoryPatient.last_name}{' '}
                    <span className="text-sm font-mono-tabular text-[#64748B]">
                      · ID #{selectedHistoryPatient.patient_id}
                    </span>
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      exportRowsToExcelCsv(
                        `patient_history_${selectedHistoryPatient.patient_id}.csv`,
                        ['Date', 'Time', 'Physician', 'Source', 'Visit Status', 'Diagnosis', 'Order Ref', 'Test', 'Result', 'Flag'],
                        patientHistoryRows.map((r) => [
                          r.date,
                          r.time,
                          r.physician,
                          r.source,
                          r.visitStatus,
                          r.diagnosis,
                          r.orderRef,
                          r.testName,
                          r.resultValue,
                          r.flag,
                        ])
                      )
                    }
                    className="px-4 py-1.5 text-xs font-semibold text-white bg-[#14181F] rounded-full cursor-pointer"
                  >
                    Export History (CSV)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedHistoryPatient(null)}
                    className="p-1.5 text-[#8492A6] hover:text-[#14181F] cursor-pointer"
                    aria-label="Close patient history"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 text-xs bg-[#F8FAFC] p-4 rounded-2xl border border-[#E5ECF4]">
                <div>
                  <span className="block text-[#64748B] uppercase font-semibold">Date of Birth</span>
                  <span className="font-mono-tabular font-medium text-[#14181F] mt-0.5 block">
                    {selectedHistoryPatient.date_of_birth}
                  </span>
                </div>
                <div>
                  <span className="block text-[#64748B] uppercase font-semibold">Gender</span>
                  <span className="font-medium text-[#14181F] mt-0.5 block">
                    {selectedHistoryPatient.gender}
                  </span>
                </div>
                <div>
                  <span className="block text-[#64748B] uppercase font-semibold">Phone</span>
                  <span className="font-mono-tabular font-medium text-[#14181F] mt-0.5 block">
                    {selectedHistoryPatient.phone}
                  </span>
                </div>
                <div>
                  <span className="block text-[#64748B] uppercase font-semibold">Email</span>
                  <span className="font-medium text-[#14181F] mt-0.5 block truncate">
                    {selectedHistoryPatient.email ?? '—'}
                  </span>
                </div>
                <div>
                  <span className="block text-[#64748B] uppercase font-semibold">Address</span>
                  <span className="font-medium text-[#14181F] mt-0.5 block truncate">
                    {selectedHistoryPatient.address ?? '—'}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E5ECF4] text-[11px] uppercase text-[#64748B]">
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Time</th>
                      <th className="py-2.5 px-3">Physician</th>
                      <th className="py-2.5 px-3">Visit Status</th>
                      <th className="py-2.5 px-3">Diagnosis</th>
                      <th className="py-2.5 px-3">Order Ref</th>
                      <th className="py-2.5 px-3">Lab Test</th>
                      <th className="py-2.5 px-3">Result</th>
                      <th className="py-2.5 px-3">Flag</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {patientHistoryRows.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-6 text-center text-[#64748B]">
                          No clinical visits recorded for this patient yet.
                        </td>
                      </tr>
                    ) : (
                      patientHistoryRows.map((row) => (
                        <tr key={row.key} className="hover:bg-[#F8FAFC]">
                          <td className="py-2.5 px-3 font-mono-tabular whitespace-nowrap">{row.date}</td>
                          <td className="py-2.5 px-3 font-mono-tabular whitespace-nowrap">{row.time}</td>
                          <td className="py-2.5 px-3 whitespace-nowrap">{row.physician}</td>
                          <td className="py-2.5 px-3">
                            <StatusLabel value={row.visitStatus} />
                          </td>
                          <td className="py-2.5 px-3 text-xs text-[#526071] max-w-[200px]">
                            {row.diagnosis}
                          </td>
                          <td className="py-2.5 px-3 font-mono-tabular text-xs">{row.orderRef}</td>
                          <td className="py-2.5 px-3">{row.testName}</td>
                          <td className="py-2.5 px-3 font-mono-tabular">{row.resultValue}</td>
                          <td className="py-2.5 px-3">
                            {row.flag !== '—' ? <StatusLabel value={row.flag} /> : '—'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
