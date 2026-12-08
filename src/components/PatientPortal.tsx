import React, { useRef, useState } from 'react';
import { CalendarCheck2, LogOut, Printer, ShieldCheck, Stethoscope } from 'lucide-react';
import { MediTraceDatabase, UserAccount } from '../types/meditrace';
import { getFreeSlotsForDoctor } from '../data/meditraceStore';
import { bookAppointmentApi, updateAppointmentApi } from '../lib/api';
import { StatusLabel } from './StatusText';
import { SearchableSelect } from './SearchableSelect';
import { FindDoctorSection } from './FindDoctorSection';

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

  const [portalView, setPortalView] = useState<'overview' | 'find-doctor'>('overview');
  const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [selectedTime, setSelectedTime] = useState('');
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const bookSectionRef = useRef<HTMLElement>(null);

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

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (!doctorId || !selectedTime) throw new Error('Select a doctor and an available time slot.');
      const res = await bookAppointmentApi({
        patient_id: patient.patient_id,
        physician_id: Number(doctorId),
        appointment_date: date,
        start_time: selectedTime,
        reason,
        booking_source: 'Online',
        initialStatus: 'Scheduled',
      });
      onUpdateDb(res.db);
      setSelectedTime('');
      setReason('');
      setMsg({ type: 'ok', text: 'Appointment booked successfully.' });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Booking failed.' });
    }
  };

  const handleCancelAppt = async (appointmentId: number) => {
    try {
      const res = await updateAppointmentApi(appointmentId, { status: 'Cancelled' });
      onUpdateDb(res.db);
      setMsg({ type: 'ok', text: 'Appointment cancelled.' });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Unable to cancel appointment.' });
    }
  };

  const handleSelectDoctorFromDirectory = (physicianId: number) => {
    const doc = db.physicians.find((d) => d.physician_id === physicianId);
    setDoctorId(String(physicianId));
    setSelectedTime('');
    setPortalView('overview');
    setMsg({
      type: 'ok',
      text: doc
        ? `${doc.full_name} selected. Choose a date and available slot below to book.`
        : 'Doctor selected. Choose a date and available slot below.',
    });
    window.setTimeout(() => {
      bookSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  return (
    <div className="min-h-screen">
      <header className="no-print bg-[#EDF2F7]/85 backdrop-blur border-b border-[#DCE4EE] px-6 h-16 flex items-center justify-between gap-8">
        <div className="flex items-center gap-2.5 font-bold text-[#14181F] whitespace-nowrap shrink-0">
          <span className="w-8 h-8 rounded-full bg-white border border-[#DCE4EE] p-1 overflow-hidden flex items-center justify-center shrink-0">
            <img
              src="/assets/aistudio/c01a4dbf74c3b6eb322bab283757962b.jpg_8a129999.jpeg"
              alt="MediTrace logo"
              className="w-full h-full object-contain"
            />
          </span>
          <span>MediTrace</span>
        </div>

        <nav className="flex items-center gap-6 text-sm font-medium">
          <button
            type="button"
            onClick={() => setPortalView('overview')}
            className={`py-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              portalView === 'overview'
                ? 'text-[#14181F] font-semibold underline underline-offset-8 decoration-2 decoration-[#14181F]'
                : 'text-[#526071] hover:text-[#14181F]'
            }`}
          >
            My Portal
          </button>
          <button
            type="button"
            onClick={() => setPortalView('find-doctor')}
            className={`py-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              portalView === 'find-doctor'
                ? 'text-[#14181F] font-semibold underline underline-offset-8 decoration-2 decoration-[#14181F]'
                : 'text-[#526071] hover:text-[#14181F]'
            }`}
          >
            Find a Doctor
          </button>
        </nav>

        <div className="flex items-center gap-4 text-sm shrink-0">
          <span className="hidden sm:inline text-[#526071] whitespace-nowrap">
            {patient.first_name} {patient.last_name} · ID #{patient.patient_id}
          </span>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-[#14181F] bg-white border border-[#DCE4EE] rounded-full hover:border-[#14181F] cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-6 print-full">
        {portalView === 'find-doctor' ? (
          <FindDoctorSection
            db={db}
            patientName={`${patient.first_name} ${patient.last_name}`}
            onSelectDoctorToBook={handleSelectDoctorFromDirectory}
            onBackToPortal={() => setPortalView('overview')}
          />
        ) : (
          <>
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

        <section className="next-up-gradient rounded-[24px] p-7 text-white print-card space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-white/80">
                Patient Portal · ID #{patient.patient_id}
              </p>
              <h1 className="text-3xl font-light mt-1">
                Hello, <span className="font-semibold">{patient.first_name} {patient.last_name}</span>
              </h1>
            </div>
            <div className="no-print flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setPortalView('find-doctor')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#14181F] hover:bg-[#262D38] rounded-full transition-colors cursor-pointer whitespace-nowrap"
              >
                <Stethoscope className="w-3.5 h-3.5" />
                <span>Find a Doctor</span>
              </button>
              <button
                type="button"
                onClick={() => bookSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-[#14181F] bg-white/95 hover:bg-white rounded-full transition-colors cursor-pointer whitespace-nowrap"
              >
                <CalendarCheck2 className="w-3.5 h-3.5" />
                <span>Quick Book</span>
              </button>
            </div>
          </div>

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

        <section ref={bookSectionRef} className="no-print surface-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-[#14181F]">Book an Appointment</h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Pick a specialist directly or explore doctors by specialty, location, and patient opinions.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPortalView('find-doctor')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#4E69D6] bg-[#7B93F0]/12 hover:bg-[#7B93F0]/22 rounded-full transition-colors cursor-pointer whitespace-nowrap"
            >
              <Stethoscope className="w-3.5 h-3.5" />
              <span>Find a Doctor &amp; Compare Opinions &rarr;</span>
            </button>
          </div>
          <form onSubmit={handleBook} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
              <div>
                <SearchableSelect
                  label="Doctor"
                  value={doctorId}
                  onChange={(val) => {
                    setDoctorId(val);
                    setSelectedTime('');
                  }}
                  options={db.physicians.map((doc) => ({
                    value: String(doc.physician_id),
                    label: `${doc.full_name} (${doc.specialization})`,
                    searchText: doc.specialization,
                  }))}
                  placeholder="Choose doctor..."
                  typePlaceholder="Type doctor name or specialty..."
                  required
                  emptyMessage="No matching doctors"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1.5">Date</label>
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
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1.5">Reason</label>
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
                  <th className="py-2.5 px-3 no-print">Action</th>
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
                      <td className="py-2.5 px-3">
                        {a.status === 'Scheduled' && (
                          <button
                            type="button"
                            onClick={() => handleCancelAppt(a.appointment_id)}
                            className="no-print px-3 py-1 text-xs font-medium text-rose-700 border border-rose-200 rounded-full hover:bg-rose-50 cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </td>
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

          <section className="surface-card p-6 space-y-3">
            <div className="flex items-center gap-2 text-[#4E69D6]">
              <ShieldCheck className="w-5 h-5" />
              <h2 className="text-base font-bold text-[#14181F]">Portal Account Security</h2>
            </div>
            <p className="text-sm text-[#526071]">
              Your MediTrace Patient Portal is protected by your Patient ID and password.
            </p>
            <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4] text-xs space-y-1.5">
              <div>
                <span className="text-[#64748B] uppercase font-semibold">Linked Email: </span>
                <span className="font-medium text-[#14181F]">{user.email ?? patient.email ?? '—'}</span>
              </div>
              <div>
                <span className="text-[#64748B] uppercase font-semibold">Patient ID: </span>
                <span className="font-mono-tabular font-semibold text-[#14181F]">#{patient.patient_id}</span>
              </div>
            </div>
          </section>
        </div>
          </>
        )}
      </main>
    </div>
  );
};
