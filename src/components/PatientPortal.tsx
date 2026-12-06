import React, { useState } from 'react';
import { LogOut, Plus, Printer } from 'lucide-react';
import { MediTraceDatabase, UserAccount } from '../types/meditrace';
import { bookAppointmentRecord, getFreeSlotsForDoctor } from '../data/meditraceStore';
import { StatusLabel } from './StatusText';

interface PatientPortalProps {
  db: MediTraceDatabase;
  user: UserAccount;
  onUpdateDb: (nextDb: MediTraceDatabase) => void;
  onLogout: () => void;
}

const DAYS = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const PatientPortal: React.FC<PatientPortalProps> = ({
  db,
  user,
  onUpdateDb,
  onLogout,
}) => {
  const patient = db.patients.find((p) => p.user_id === user.user_id) ||
    db.patients.find((p) => String(p.patient_id) === user.username);

  const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [selectedTime, setSelectedTime] = useState('');
  const [reason, setReason] = useState('');
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  if (!patient) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="surface-card p-8 text-center">
          <p className="text-[#526071] mb-4">Patient profile not found.</p>
          <button
            type="button"
            onClick={onLogout}
            className="px-5 py-2 text-sm font-semibold text-white bg-[#14181F] rounded-full cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const myAppts = db.appointments
    .filter((a) => a.patient_id === patient.patient_id)
    .sort((a, b) => b.appointment_date.localeCompare(a.appointment_date));

  const myApptIds = new Set(myAppts.map((a) => a.appointment_id));
  const myOrders = db.orders.filter((o) => myApptIds.has(o.appointment_id));
  const myOrderMap = new Map(myOrders.map((o) => [o.order_id, o]));

  const myResults = db.results
    .filter((r) => myOrderMap.has(r.order_id))
    .map((r) => {
      const order = myOrderMap.get(r.order_id)!;
      const appt = myAppts.find((a) => a.appointment_id === order.appointment_id);
      const test = db.testTypes.find((t) => t.test_type_id === order.test_type_id);
      return {
        result_id: r.result_id,
        visit_date: appt?.appointment_date ?? '',
        order_ref: order.order_ref,
        test_name: test?.test_name ?? '',
        result_value: r.result_value,
        unit: test?.unit ?? '—',
        reference_range: test?.reference_range ?? '—',
        flag: r.flag,
        remarks: r.remarks ?? '—',
      };
    });

  const pendingTests = myOrders
    .filter((o) => o.status !== 'Completed')
    .map((o) => ({
      order_ref: o.order_ref,
      test_name: db.testTypes.find((t) => t.test_type_id === o.test_type_id)?.test_name ?? '',
      status: o.status,
    }));

  const freeSlots = doctorId && date ? getFreeSlotsForDoctor(db, Number(doctorId), date) : [];

  const handleBook = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (!doctorId || !selectedTime) throw new Error('Select a doctor and an available time slot.');
      const { db: nextDb } = bookAppointmentRecord(db, {
        patient_id: patient.patient_id,
        physician_id: Number(doctorId),
        booked_by: user.user_id,
        appointment_date: date,
        start_time: selectedTime,
        reason,
        booking_source: 'Online',
        initialStatus: 'Scheduled',
      });
      onUpdateDb(nextDb);
      setSelectedTime('');
      setReason('');
      setMsg({ type: 'ok', text: 'Appointment booked successfully.' });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Booking failed.' });
    }
  };

  const handlePasswordChange = (e: React.FormEvent) => {
    e.preventDefault();
    if (currentPw !== user.password) {
      setMsg({ type: 'err', text: 'Current password is incorrect.' });
      return;
    }
    if (newPw.length < 6 || newPw !== confirmPw) {
      setMsg({ type: 'err', text: 'New password must be at least 6 characters and match.' });
      return;
    }
    onUpdateDb({
      ...db,
      users: db.users.map((u) => (u.user_id === user.user_id ? { ...u, password: newPw } : u)),
    });
    setCurrentPw('');
    setNewPw('');
    setConfirmPw('');
    setMsg({ type: 'ok', text: 'Password updated successfully.' });
  };

  return (
    <div className="min-h-screen">
      <header className="no-print bg-[#EDF2F7]/85 backdrop-blur border-b border-[#DCE4EE] px-6 h-16 flex items-center justify-between">
        <div className="flex items-center gap-2.5 font-bold text-[#14181F]">
          <span className="w-8 h-8 rounded-full bg-[#14181F] text-white flex items-center justify-center">
            <Plus className="w-4 h-4 stroke-[2.5]" />
          </span>
          <span>MediTrace</span>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <span className="text-[#526071]">
            {patient.first_name} {patient.last_name} · Patient ID #{patient.patient_id}
          </span>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-[#14181F] bg-white border border-[#DCE4EE] rounded-full hover:border-[#14181F] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-6 print-full">
        {msg && (
          <div
            className={`no-print p-3.5 rounded-2xl border text-sm font-medium ${
              msg.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {msg.text}
          </div>
        )}

        <section className="next-up-gradient rounded-[24px] p-7 text-white print-card">
          <p className="text-xs font-semibold uppercase tracking-wider text-white/80">
            Patient Portal · ID #{patient.patient_id}
          </p>
          <h1 className="text-3xl font-light mt-1 mb-5">
            Hello, <span className="font-semibold">{patient.first_name} {patient.last_name}</span>
          </h1>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
            <div>
              <span className="block text-[11px] uppercase text-white/75 font-semibold">Date of Birth</span>
              <span className="font-mono-tabular font-medium">{patient.date_of_birth}</span>
            </div>
            <div>
              <span className="block text-[11px] uppercase text-white/75 font-semibold">Gender</span>
              <span className="font-medium">{patient.gender}</span>
            </div>
            <div>
              <span className="block text-[11px] uppercase text-white/75 font-semibold">Phone</span>
              <span className="font-mono-tabular font-medium">{patient.phone}</span>
            </div>
            <div>
              <span className="block text-[11px] uppercase text-white/75 font-semibold">Address</span>
              <span className="font-medium">{patient.address ?? '—'}</span>
            </div>
          </div>
        </section>

        <section className="surface-card p-6 print-card">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h2 className="text-base font-bold text-[#14181F]">My Lab Results</h2>
            <button
              type="button"
              onClick={() => window.print()}
              className="no-print inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#14181F] bg-white border border-[#D4DDE8] rounded-full hover:border-[#14181F] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5ECF4] text-[11px] uppercase text-[#64748B]">
                  <th className="py-2.5 px-3">Visit Date</th>
                  <th className="py-2.5 px-3">Order Ref</th>
                  <th className="py-2.5 px-3">Test</th>
                  <th className="py-2.5 px-3">Result</th>
                  <th className="py-2.5 px-3">Reference</th>
                  <th className="py-2.5 px-3">Flag</th>
                  <th className="py-2.5 px-3">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {myResults.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-[#64748B]">
                      No completed lab results yet.
                    </td>
                  </tr>
                ) : (
                  myResults.map((r) => (
                    <tr key={r.result_id} className="hover:bg-[#F8FAFC]">
                      <td className="py-2.5 px-3 font-mono-tabular">{r.visit_date}</td>
                      <td className="py-2.5 px-3 font-mono-tabular font-medium">{r.order_ref}</td>
                      <td className="py-2.5 px-3 font-medium text-[#14181F]">{r.test_name}</td>
                      <td className="py-2.5 px-3 font-mono-tabular">
                        {r.result_value} {r.unit !== '—' ? r.unit : ''}
                      </td>
                      <td className="py-2.5 px-3 text-[#526071]">{r.reference_range}</td>
                      <td className="py-2.5 px-3">
                        <StatusLabel value={r.flag} />
                      </td>
                      <td className="py-2.5 px-3 text-[#526071]">{r.remarks}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {pendingTests.length > 0 && (
          <section className="surface-card p-6 print-card">
            <h2 className="text-base font-bold text-[#14181F] mb-3">Tests in Progress</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5ECF4] text-[11px] uppercase text-[#64748B]">
                    <th className="py-2.5 px-3">Order Ref</th>
                    <th className="py-2.5 px-3">Test Name</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {pendingTests.map((t) => (
                    <tr key={t.order_ref}>
                      <td className="py-2.5 px-3 font-mono-tabular">{t.order_ref}</td>
                      <td className="py-2.5 px-3">{t.test_name}</td>
                      <td className="py-2.5 px-3">
                        <StatusLabel value={t.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section className="no-print surface-card p-6">
          <h2 className="text-base font-bold text-[#14181F] mb-4">Book an Appointment</h2>
          <form onSubmit={handleBook} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Doctor</label>
                <select
                  value={doctorId}
                  onChange={(e) => {
                    setDoctorId(e.target.value);
                    setSelectedTime('');
                  }}
                  required
                  className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-white"
                >
                  <option value="">Choose doctor...</option>
                  {db.physicians.map((doc) => (
                    <option key={doc.physician_id} value={doc.physician_id}>
                      {doc.full_name} ({doc.specialization})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Date</label>
                <input
                  type="date"
                  value={date}
                  min={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setSelectedTime('');
                  }}
                  required
                  className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Reason</label>
                <input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl"
                />
              </div>
            </div>

            {doctorId && date && (
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-2">
                  Free Slots
                </label>
                {freeSlots.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {freeSlots.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setSelectedTime(slot)}
                        className={`px-4 py-1.5 text-xs font-semibold rounded-full border font-mono-tabular cursor-pointer ${
                          selectedTime === slot
                            ? 'bg-[#14181F] text-white border-[#14181F]'
                            : 'bg-white text-[#14181F] border-[#D4DDE8] hover:border-[#14181F]'
                        }`}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#64748B]">
                    No free slots available on this day. Refer to the doctors&apos; timings below.
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={!selectedTime}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-[#14181F] hover:bg-[#262D38] disabled:opacity-40 rounded-full cursor-pointer"
            >
              Confirm Booking
            </button>
          </form>
        </section>

        <section className="surface-card p-6 print-card">
          <h2 className="text-base font-bold text-[#14181F] mb-3">My Appointments</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5ECF4] text-[11px] uppercase text-[#64748B]">
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Time</th>
                  <th className="py-2.5 px-3">Doctor</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Reason</th>
                  <th className="py-2.5 px-3">Diagnosis</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {myAppts.map((a) => {
                  const doc = db.physicians.find((d) => d.physician_id === a.physician_id);
                  return (
                    <tr key={a.appointment_id}>
                      <td className="py-2.5 px-3 font-mono-tabular">{a.appointment_date}</td>
                      <td className="py-2.5 px-3 font-mono-tabular">{a.start_time}</td>
                      <td className="py-2.5 px-3 font-medium">{doc?.full_name}</td>
                      <td className="py-2.5 px-3">
                        <StatusLabel value={a.status} />
                      </td>
                      <td className="py-2.5 px-3 text-[#526071]">{a.reason ?? '—'}</td>
                      <td className="py-2.5 px-3 text-[#526071]">{a.diagnosis ?? '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <div className="no-print grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="surface-card p-6">
            <h2 className="text-base font-bold text-[#14181F] mb-3">Doctors&apos; Timings</h2>
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5ECF4] text-[#64748B] uppercase">
                  <th className="py-2">Doctor</th>
                  <th className="py-2">Day</th>
                  <th className="py-2">Hours</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {db.availability.map((av) => {
                  const doc = db.physicians.find((d) => d.physician_id === av.physician_id);
                  return (
                    <tr key={av.availability_id}>
                      <td className="py-2 font-medium text-[#14181F]">{doc?.full_name}</td>
                      <td className="py-2 text-[#526071]">{DAYS[av.day_of_week]}</td>
                      <td className="py-2 font-mono-tabular text-[#526071]">
                        {av.start_time} – {av.end_time}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>

          <section className="surface-card p-6">
            <h2 className="text-base font-bold text-[#14181F] mb-3">Change Password</h2>
            <form onSubmit={handlePasswordChange} className="space-y-3">
              <input
                type="password"
                placeholder="Current password"
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                required
                className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl"
              />
              <input
                type="password"
                placeholder="New password (min 6 chars)"
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                minLength={6}
                required
                className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl"
              />
              <input
                type="password"
                placeholder="Confirm new password"
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                minLength={6}
                required
                className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl"
              />
              <button
                type="submit"
                className="px-5 py-2 text-sm font-semibold text-white bg-[#14181F] hover:bg-[#262D38] rounded-full cursor-pointer"
              >
                Update Password
              </button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
};
