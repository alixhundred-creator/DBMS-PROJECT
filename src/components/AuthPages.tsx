import React, { useState } from 'react';
import { ArrowLeft, KeyRound, Lock, UserCheck, UserPlus } from 'lucide-react';
import { loginApi, registerPatientPublicApi } from '../lib/api';
import { Gender, MediTraceDatabase, UserAccount } from '../types/meditrace';

interface AuthPagesProps {
  mode: 'staff-login' | 'patient-login' | 'register';
  externalError?: string | null;
  onClearExternalError?: () => void;
  onAuthSuccess: (user: UserAccount, db: MediTraceDatabase) => void;
  onNavigate: (page: 'home' | 'staff-login' | 'patient-login' | 'register') => void;
}

const DEMO_STAFF_ACCOUNTS = [
  { label: 'Admin', role: 'Administrator', identifier: 'admin', password: 'admin123' },
  { label: 'Reception', role: 'Receptionist', identifier: 'recep1', password: 'recep123' },
  { label: 'Dr. Ahmed', role: 'Physician', identifier: 'dr.ahmed', password: 'doc123' },
  { label: 'Lab Tech', role: 'LabTechnician', identifier: 'tech1', password: 'tech123' },
];

const DEMO_PATIENT_ACCOUNTS = [
  { label: 'Patient #1', name: 'Ali Khan', identifier: '1', password: 'pat123' },
  { label: 'Patient #2', name: 'Ayesha Noor', identifier: '2', password: 'pat123' },
];

export const AuthPages: React.FC<AuthPagesProps> = ({
  mode,
  externalError,
  onClearExternalError,
  onAuthSuccess,
  onNavigate,
}) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState<Gender>('Male');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [regPassword, setRegPassword] = useState('');

  const displayedError = error || externalError || null;
  const isStaff = mode === 'staff-login';
  const isRegister = mode === 'register';

  const performLogin = async (
    loginIdentifier: string,
    loginPassword: string,
    portalType: 'staff' | 'patient'
  ) => {
    setError(null);
    onClearExternalError?.();
    setSubmitting(true);
    try {
      const res = await loginApi(loginIdentifier, loginPassword, portalType);
      onAuthSuccess(res.user, res.db);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await performLogin(identifier, password, isStaff ? 'staff' : 'patient');
  };

  const handleQuickDemoLogin = async (
    demoId: string,
    demoPass: string,
    portalType: 'staff' | 'patient'
  ) => {
    setIdentifier(demoId);
    setPassword(demoPass);
    await performLogin(demoId, demoPass, portalType);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    onClearExternalError?.();
    setSubmitting(true);
    try {
      const res = await registerPatientPublicApi({
        first_name: firstName,
        last_name: lastName,
        date_of_birth: dob,
        gender,
        phone,
        email: email.trim() || undefined,
        address: address.trim() || undefined,
        password: regPassword,
      });
      onAuthSuccess(res.user, res.db);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete registration.');
    } finally {
      setSubmitting(false);
    }
  };

  const switchMode = (next: 'home' | 'staff-login' | 'patient-login' | 'register') => {
    setError(null);
    onClearExternalError?.();
    setIdentifier('');
    setPassword('');
    onNavigate(next);
  };

  return (
    <div className="min-h-screen flex flex-col text-[#14181F]">
      <header className="bg-[#EDF2F7]/85 backdrop-blur border-b border-[#DCE4EE] px-6 h-16 flex items-center justify-between">
        <button
          type="button"
          onClick={() => switchMode('home')}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#526071] hover:text-[#14181F] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </button>
        <div className="flex items-center gap-2.5 font-bold text-[#14181F]">
          <span className="w-8 h-8 rounded-full bg-white border border-[#DCE4EE] p-1 overflow-hidden flex items-center justify-center shrink-0">
            <img
              src="/assets/aistudio/c01a4dbf74c3b6eb322bab283757962b.jpg_8a129999.jpeg"
              alt="MediTrace logo"
              className="w-full h-full object-contain"
            />
          </span>
          <span>MediTrace</span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className={`w-full ${isRegister ? 'max-w-lg' : 'max-w-md'} surface-card p-8`}>
          <div className="mb-6">
            <div className="w-10 h-10 rounded-full bg-[#7B93F0]/15 text-[#4E69D6] flex items-center justify-center mb-3">
              {isStaff ? (
                <Lock className="w-5 h-5" />
              ) : isRegister ? (
                <UserPlus className="w-5 h-5" />
              ) : (
                <UserCheck className="w-5 h-5" />
              )}
            </div>
            <h1 className="text-2xl font-light text-[#14181F]">
              {isStaff ? (
                <>
                  Staff <span className="font-semibold">Login</span>
                </>
              ) : isRegister ? (
                <>
                  New Patient <span className="font-semibold">Registration</span>
                </>
              ) : (
                <>
                  Patient <span className="font-semibold">Portal</span>
                </>
              )}
            </h1>
            <p className="text-sm text-[#526071] mt-1">
              {isStaff
                ? 'Sign in with your clinic staff username and password, or choose a demo ID below.'
                : isRegister
                ? 'Create your patient profile to book appointments and access lab reports.'
                : 'Sign in with your Patient ID (e.g. 1) or username and password.'}
            </p>
          </div>

          {displayedError && (
            <div className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
              {displayedError}
            </div>
          )}

          {isRegister ? (
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#526071] mb-1.5">
                    First Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="e.g. Sara"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#DCE4EE] bg-white focus:outline-none focus:border-[#4E69D6]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#526071] mb-1.5">
                    Last Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="e.g. Ahmed"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#DCE4EE] bg-white focus:outline-none focus:border-[#4E69D6]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#526071] mb-1.5">
                    Date of Birth *
                  </label>
                  <input
                    type="date"
                    required
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#DCE4EE] bg-white focus:outline-none focus:border-[#4E69D6]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#526071] mb-1.5">
                    Gender *
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as Gender)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#DCE4EE] bg-white focus:outline-none focus:border-[#4E69D6]"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#526071] mb-1.5">
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0300-1234567"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#DCE4EE] bg-white focus:outline-none focus:border-[#4E69D6]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#526071] mb-1.5">
                    Email (optional)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#DCE4EE] bg-white focus:outline-none focus:border-[#4E69D6]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#526071] mb-1.5">
                  Address (optional)
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street, area, city"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#DCE4EE] bg-white focus:outline-none focus:border-[#4E69D6]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#526071] mb-1.5">
                  Portal Password * (min 6 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Choose a password"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#DCE4EE] bg-white focus:outline-none focus:border-[#4E69D6]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 px-5 text-sm font-semibold text-white bg-[#14181F] hover:bg-[#262D38] disabled:opacity-50 rounded-full transition-colors cursor-pointer"
              >
                {submitting ? 'Creating account...' : 'Create Account & Continue'}
              </button>
            </form>
          ) : (
            <>
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#526071] mb-1.5">
                    {isStaff ? 'Username' : 'Patient ID or Username'}
                  </label>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={isStaff ? 'e.g. admin, recep1, dr.ahmed, tech1' : 'e.g. 1 or pat_1'}
                    autoComplete="username"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#DCE4EE] bg-white focus:outline-none focus:border-[#4E69D6]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#526071] mb-1.5">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    autoComplete="current-password"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#DCE4EE] bg-white focus:outline-none focus:border-[#4E69D6]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-5 text-sm font-semibold text-white bg-[#14181F] hover:bg-[#262D38] disabled:opacity-50 rounded-full transition-colors cursor-pointer flex items-center justify-center gap-2"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>
                    {submitting
                      ? 'Signing in...'
                      : isStaff
                      ? 'Sign In (Staff)'
                      : 'Sign In (Patient)'}
                  </span>
                </button>
              </form>

              <div className="mt-6 pt-5 border-t border-[#E5ECF4]">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#6B7A8C] mb-3">
                  Quick Demo IDs
                </p>
                {isStaff ? (
                  <div className="grid grid-cols-2 gap-2">
                    {DEMO_STAFF_ACCOUNTS.map((acc) => (
                      <button
                        key={acc.identifier}
                        type="button"
                        disabled={submitting}
                        onClick={() => handleQuickDemoLogin(acc.identifier, acc.password, 'staff')}
                        className="text-left p-2.5 rounded-xl border border-[#DCE4EE] bg-[#F7FAFC] hover:border-[#4E69D6] hover:bg-white transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <div className="text-xs font-semibold text-[#14181F]">{acc.label}</div>
                        <div className="text-[11px] text-[#526071] truncate">
                          {acc.identifier} / {acc.password}
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {DEMO_PATIENT_ACCOUNTS.map((acc) => (
                      <button
                        key={acc.identifier}
                        type="button"
                        disabled={submitting}
                        onClick={() => handleQuickDemoLogin(acc.identifier, acc.password, 'patient')}
                        className="text-left p-2.5 rounded-xl border border-[#DCE4EE] bg-[#F7FAFC] hover:border-[#4E69D6] hover:bg-white transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <div className="text-xs font-semibold text-[#14181F]">
                          {acc.label} · {acc.name}
                        </div>
                        <div className="text-[11px] text-[#526071]">
                          ID {acc.identifier} / {acc.password}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          <div className="mt-6 pt-5 border-t border-[#E5ECF4] flex flex-wrap items-center justify-between gap-2 text-xs text-[#526071]">
            {isRegister ? (
              <button
                type="button"
                onClick={() => switchMode('patient-login')}
                className="text-[#4E69D6] hover:underline font-medium cursor-pointer"
              >
                Already registered? Patient Sign In
              </button>
            ) : (
              <button
                type="button"
                onClick={() => switchMode(isStaff ? 'patient-login' : 'staff-login')}
                className="text-[#4E69D6] hover:underline font-medium cursor-pointer"
              >
                {isStaff ? 'Patient? Go to Patient Portal' : 'Staff? Go to Staff Login'}
              </button>
            )}

            {!isStaff && !isRegister && (
              <button
                type="button"
                onClick={() => switchMode('register')}
                className="text-[#4E69D6] hover:underline font-medium cursor-pointer"
              >
                New Patient? Register
              </button>
            )}

            <button
              type="button"
              onClick={() => switchMode('home')}
              className="text-[#526071] hover:text-[#14181F] font-medium cursor-pointer"
            >
              Return Home
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
