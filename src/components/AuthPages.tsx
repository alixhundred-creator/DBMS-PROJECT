import React, { useState } from 'react';
import { ArrowLeft, KeyRound, Lock, Plus, UserCheck } from 'lucide-react';
import { Gender, MediTraceDatabase, UserAccount } from '../types/meditrace';
import {
  bookAppointmentRecord,
  getFreeSlotsForDoctor,
  registerPatientRecord,
} from '../data/meditraceStore';

interface AuthPagesProps {
  mode: 'staff-login' | 'patient-login' | 'forgot' | 'register';
  db: MediTraceDatabase;
  onUpdateDb: (nextDb: MediTraceDatabase) => void;
  onLoginSuccess: (user: UserAccount) => void;
  onNavigate: (page: 'home' | 'staff-login' | 'patient-login' | 'forgot' | 'register') => void;
}

const DEMO_STAFF = [
  { label: 'Admin', username: 'admin', password: 'admin123' },
  { label: 'Receptionist', username: 'recep1', password: 'recep123' },
  { label: 'Physician', username: 'dr.ahmed', password: 'doc123' },
  { label: 'Lab Tech', username: 'tech1', password: 'tech123' },
];

export const AuthPages: React.FC<AuthPagesProps> = ({
  mode,
  db,
  onUpdateDb,
  onLoginSuccess,
  onNavigate,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [otpPid, setOtpPid] = useState('');
  const [otpChannel, setOtpChannel] = useState<'email' | 'phone'>('email');
  const [generatedOtp, setGeneratedOtp] = useState<string | null>(null);
  const [enteredOtp, setEnteredOtp] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');

  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState<Gender>('Male');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [doctorId, setDoctorId] = useState<string>('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState('');
  const [reason, setReason] = useState('');

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const isStaff = mode === 'staff-login';
    const user = db.users.find(
      (u) =>
        u.username.trim().toLowerCase() === username.trim().toLowerCase() &&
        u.is_active &&
        (u.role !== 'Patient') === isStaff
    );
    if (!user || user.password !== password) {
      setError(isStaff ? 'Invalid staff username or password.' : 'Invalid Patient ID or password.');
      return;
    }
    onLoginSuccess(user);
  };

  const handleSendOtp = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const pid = Number(otpPid.trim());
    const patient = db.patients.find((p) => p.patient_id === pid);
    if (!patient) {
      setError('No patient found with that Patient ID.');
      return;
    }
    const code = String(Math.floor(100000 + Math.random() * 900000));
    setGeneratedOtp(code);
    setNotice(
      `Demo OTP sent to ${otpChannel === 'email' ? patient.email || 'registered email' : patient.phone}: ${code}`
    );
  };

  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!generatedOtp || enteredOtp.trim() !== generatedOtp) {
      setError('The 6-digit code does not match.');
      return;
    }
    if (newPw.length < 6 || newPw !== confirmPw) {
      setError('Password must be at least 6 characters and both fields must match.');
      return;
    }
    const pid = Number(otpPid.trim());
    const patient = db.patients.find((p) => p.patient_id === pid);
    if (!patient || !patient.user_id) {
      setError('Patient portal account not found.');
      return;
    }
    onUpdateDb({
      ...db,
      users: db.users.map((u) =>
        u.user_id === patient.user_id ? { ...u, password: newPw } : u
      ),
    });
    setGeneratedOtp(null);
    setNotice('Password updated. You can log in now.');
    onNavigate('patient-login');
  };

  const handleRegisterBook = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const docId = Number(doctorId);
      if (!docId || !time) {
        throw new Error('Please choose a doctor, date, and available time slot.');
      }
      const { db: dbWithPatient, patient, tempPassword } = registerPatientRecord(db, {
        first_name: first,
        last_name: last,
        date_of_birth: dob,
        gender,
        phone,
        email,
        address,
      });
      const { db: finalDb } = bookAppointmentRecord(dbWithPatient, {
        patient_id: patient.patient_id,
        physician_id: docId,
        booked_by: patient.user_id,
        appointment_date: date,
        start_time: time,
        reason,
        booking_source: 'Online',
        initialStatus: 'Scheduled',
      });
      onUpdateDb(finalDb);
      setNotice(
        `Registered and booked for ${date} at ${time}. Patient ID: ${patient.patient_id} · Temporary password: ${tempPassword}`
      );
      setUsername(String(patient.patient_id));
      setPassword(tempPassword);
      onNavigate('patient-login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete registration.');
    }
  };

  const availableSlots =
    mode === 'register' && doctorId && date
      ? getFreeSlotsForDoctor(db, Number(doctorId), date)
      : [];

  return (
    <div className="min-h-screen flex flex-col text-[#14181F]">
      <header className="bg-[#EDF2F7]/85 backdrop-blur border-b border-[#DCE4EE] px-6 h-16 flex items-center justify-between">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#526071] hover:text-[#14181F] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </button>
        <div className="flex items-center gap-2 font-bold text-[#14181F]">
          <span className="w-8 h-8 rounded-full bg-[#14181F] text-white flex items-center justify-center">
            <Plus className="w-4 h-4 stroke-[2.5]" />
          </span>
          <span>MediTrace</span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        {(mode === 'staff-login' || mode === 'patient-login') && (
          <div className="w-full max-w-md surface-card p-8">
            <div className="mb-6">
              <div className="w-10 h-10 rounded-full bg-[#7B93F0]/15 text-[#4E69D6] flex items-center justify-center mb-3">
                {mode === 'staff-login' ? (
                  <Lock className="w-5 h-5" />
                ) : (
                  <UserCheck className="w-5 h-5" />
                )}
              </div>
              <h1 className="text-2xl font-light text-[#14181F]">
                {mode === 'staff-login' ? (
                  <>Staff <span className="font-semibold">Login</span></>
                ) : (
                  <>Patient <span className="font-semibold">Portal</span></>
                )}
              </h1>
              <p className="text-sm text-[#526071] mt-1">
                {mode === 'staff-login'
                  ? 'Sign in with your MediTrace staff credentials.'
                  : 'Sign in with your Patient ID to view results and appointments.'}
              </p>
            </div>

            {notice && (
              <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
                {notice}
              </div>
            )}
            {error && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
                {error}
              </div>
            )}

            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-[#526071] mb-1.5">
                  {mode === 'staff-login' ? 'Username' : 'Patient ID'}
                </label>
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={mode === 'staff-login' ? 'e.g. admin' : 'e.g. 1'}
                  required
                  className="w-full px-4 py-2.5 text-sm border border-[#D4DDE8] rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-[#526071] mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full px-4 py-2.5 text-sm border border-[#D4DDE8] rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F]"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-5 text-sm font-semibold text-white bg-[#14181F] hover:bg-[#262D38] rounded-full transition-colors cursor-pointer"
              >
                Login
              </button>
            </form>

            {mode === 'staff-login' ? (
              <div className="mt-6 pt-5 border-t border-[#E5ECF4]">
                <p className="text-xs font-semibold text-[#8492A6] uppercase tracking-wide mb-2.5">
                  Quick Demo Accounts
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {DEMO_STAFF.map((acc) => (
                    <button
                      key={acc.username}
                      type="button"
                      onClick={() => {
                        setUsername(acc.username);
                        setPassword(acc.password);
                        setError(null);
                      }}
                      className="text-left px-3 py-2 text-xs rounded-xl border border-[#DCE4EE] bg-[#F8FAFC] hover:border-[#14181F] transition-colors cursor-pointer"
                    >
                      <span className="font-semibold text-[#14181F] block">{acc.label}</span>
                      <span className="text-[#526071] font-mono-tabular">
                        {acc.username} / {acc.password}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mt-6 pt-5 border-t border-[#E5ECF4] space-y-3">
                <div className="flex items-center justify-between text-xs text-[#526071]">
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setNotice(null);
                      onNavigate('forgot');
                    }}
                    className="text-[#4E69D6] hover:underline font-medium cursor-pointer"
                  >
                    Forgot password?
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setNotice(null);
                      onNavigate('register');
                    }}
                    className="text-[#4E69D6] hover:underline font-medium cursor-pointer"
                  >
                    New patient? Register &amp; book
                  </button>
                </div>
                <div className="p-2.5 rounded-xl bg-[#F5F8FC] border border-[#DCE4EE] text-xs text-[#526071] flex items-center justify-between">
                  <span>Demo Patient: ID <strong className="font-mono-tabular text-[#14181F]">1</strong> / <strong className="font-mono-tabular text-[#14181F]">pat123</strong></span>
                  <button
                    type="button"
                    onClick={() => {
                      setUsername('1');
                      setPassword('pat123');
                    }}
                    className="text-[#14181F] font-semibold hover:underline cursor-pointer"
                  >
                    Fill
                  </button>
                </div>
              </div>
            )}

            <div className="mt-5 text-center text-xs text-[#526071]">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setNotice(null);
                  setUsername('');
                  setPassword('');
                  onNavigate(mode === 'staff-login' ? 'patient-login' : 'staff-login');
                }}
                className="text-[#4E69D6] hover:underline font-medium cursor-pointer"
              >
                {mode === 'staff-login'
                  ? 'Patient? Go to Patient Login'
                  : 'Staff? Go to Staff Login'}
              </button>
            </div>
          </div>
        )}

        {mode === 'forgot' && (
          <div className="w-full max-w-md surface-card p-8">
            <div className="mb-6">
              <div className="w-10 h-10 rounded-full bg-[#7B93F0]/15 text-[#4E69D6] flex items-center justify-center mb-3">
                <KeyRound className="w-5 h-5" />
              </div>
              <h1 className="text-2xl font-bold text-[#14181F]">Reset Patient Password</h1>
              <p className="text-sm text-[#526071] mt-1">
                Request a one-time verification code using your Patient ID.
              </p>
            </div>

            {notice && (
              <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
                {notice}
              </div>
            )}
            {error && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
                {error}
              </div>
            )}

            {!generatedOtp ? (
              <form onSubmit={handleSendOtp} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-[#526071] mb-1.5">
                    Patient ID
                  </label>
                  <input
                    value={otpPid}
                    onChange={(e) => setOtpPid(e.target.value)}
                    placeholder="e.g. 1"
                    required
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D4DDE8] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-[#526071] mb-1.5">
                    Delivery Channel
                  </label>
                  <select
                    value={otpChannel}
                    onChange={(e) => setOtpChannel(e.target.value as 'email' | 'phone')}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D4DDE8] rounded-xl bg-white"
                  >
                    <option value="email">Registered Email</option>
                    <option value="phone">Registered Phone</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#14181F] hover:bg-[#262D38] rounded-full cursor-pointer"
                >
                  Send One-Time Code
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-[#526071] mb-1.5">
                    6-Digit Code
                  </label>
                  <input
                    value={enteredOtp}
                    onChange={(e) => setEnteredOtp(e.target.value)}
                    maxLength={6}
                    required
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D4DDE8] rounded-xl font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-[#526071] mb-1.5">
                    New Password
                  </label>
                  <input
                    type="password"
                    value={newPw}
                    onChange={(e) => setNewPw(e.target.value)}
                    minLength={6}
                    required
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D4DDE8] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-[#526071] mb-1.5">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    value={confirmPw}
                    onChange={(e) => setConfirmPw(e.target.value)}
                    minLength={6}
                    required
                    className="w-full px-3.5 py-2.5 text-sm border border-[#D4DDE8] rounded-xl"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-[#14181F] hover:bg-[#262D38] rounded-full cursor-pointer"
                >
                  Change Password
                </button>
              </form>
            )}

            <div className="mt-5 text-center text-xs">
              <button
                type="button"
                onClick={() => onNavigate('patient-login')}
                className="text-[#4E69D6] hover:underline font-medium cursor-pointer"
              >
                Back to Patient Login
              </button>
            </div>
          </div>
        )}

        {mode === 'register' && (
          <div className="w-full max-w-3xl surface-card p-8">
            <h1 className="text-2xl font-bold text-[#14181F] mb-1">
              New Patient Registration &amp; Appointment
            </h1>
            <p className="text-sm text-[#526071] mb-6">
              Create your profile and reserve an open 30-minute consultation slot.
            </p>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
                {error}
              </div>
            )}

            <form onSubmit={handleRegisterBook} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">First Name</label>
                <input value={first} onChange={(e) => setFirst(e.target.value)} required className="w-full px-3 py-2 text-sm border border-[#D4DDE8] rounded-xl" />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Last Name</label>
                <input value={last} onChange={(e) => setLast(e.target.value)} required className="w-full px-3 py-2 text-sm border border-[#D4DDE8] rounded-xl" />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Date of Birth</label>
                <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} required className="w-full px-3 py-2 text-sm border border-[#D4DDE8] rounded-xl" />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Gender</label>
                <select value={gender} onChange={(e) => setGender(e.target.value as Gender)} className="w-full px-3 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-white">
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Phone</label>
                <input value={phone} onChange={(e) => setPhone(e.target.value)} required className="w-full px-3 py-2 text-sm border border-[#D4DDE8] rounded-xl" />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Email</label>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#D4DDE8] rounded-xl" />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Address</label>
                <input value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-2 text-sm border border-[#D4DDE8] rounded-xl" />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Doctor</label>
                <select
                  value={doctorId}
                  onChange={(e) => {
                    setDoctorId(e.target.value);
                    setTime('');
                  }}
                  required
                  className="w-full px-3 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-white"
                >
                  <option value="">Choose physician...</option>
                  {db.physicians
                    .filter((p) => p.is_active)
                    .map((p) => (
                      <option key={p.physician_id} value={p.physician_id}>
                        {p.full_name} ({p.specialization})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Appointment Date</label>
                <input
                  type="date"
                  value={date}
                  min={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setTime('');
                  }}
                  required
                  className="w-full px-3 py-2 text-sm border border-[#D4DDE8] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">Reason</label>
                <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Optional" className="w-full px-3 py-2 text-sm border border-[#D4DDE8] rounded-xl" />
              </div>

              {doctorId && date && (
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="block text-xs font-semibold uppercase text-[#526071] mb-2">
                    Available 30-Minute Slots
                  </label>
                  {availableSlots.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {availableSlots.map((slot) => (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => setTime(slot)}
                          className={`px-4 py-1.5 text-xs font-semibold rounded-full border font-mono-tabular cursor-pointer transition-colors ${
                            time === slot
                              ? 'bg-[#14181F] text-white border-[#14181F]'
                              : 'bg-white text-[#14181F] border-[#D4DDE8] hover:border-[#14181F]'
                          }`}
                        >
                          {slot}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#C4552D] bg-[#D96B43]/10 border border-[#D96B43]/30 rounded-xl p-3">
                      No clinic hours on this weekday for the selected physician. Try Monday/Wednesday/Friday for Dr. Ahmed, Tuesday/Thursday for Dr. Fatima, or Monday/Saturday for Dr. Kamran.
                    </p>
                  )}
                </div>
              )}

              <div className="sm:col-span-2 lg:col-span-3 pt-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => onNavigate('patient-login')}
                  className="text-sm text-[#4E69D6] hover:underline font-medium cursor-pointer"
                >
                  Already registered? Sign in
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 text-sm font-semibold text-white bg-[#14181F] hover:bg-[#262D38] rounded-full cursor-pointer"
                >
                  Register &amp; Book
                </button>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
};
