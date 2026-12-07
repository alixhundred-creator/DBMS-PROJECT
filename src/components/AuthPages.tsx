import React, { useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { ArrowLeft, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import { auth, googleAuthProvider } from '../lib/firebase';
import { setInMemoryAuthToken, syncSessionApi } from '../lib/api';
import { MediTraceDatabase, UserAccount } from '../types/meditrace';

interface AuthPagesProps {
  mode: 'staff-login' | 'patient-login' | 'register';
  externalError?: string | null;
  onClearExternalError?: () => void;
  onSetPortalIntent: (intent: 'staff' | 'patient') => void;
  onAuthSuccess: (user: UserAccount, db: MediTraceDatabase) => void;
  onNavigate: (page: 'home' | 'staff-login' | 'patient-login' | 'register') => void;
}

export const AuthPages: React.FC<AuthPagesProps> = ({
  mode,
  externalError,
  onClearExternalError,
  onSetPortalIntent,
  onAuthSuccess,
  onNavigate,
}) => {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const displayedError = error || externalError || null;

  const handleGoogleLogin = async (portalType: 'staff' | 'patient') => {
    setError(null);
    onClearExternalError?.();
    setSubmitting(true);
    onSetPortalIntent(portalType);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const token = await cred.user.getIdToken();
      setInMemoryAuthToken(token);
      const res = await syncSessionApi(portalType);
      onAuthSuccess(res.user, res.db);
    } catch (err) {
      setInMemoryAuthToken(null);
      await signOut(auth).catch(() => {});
      setError(
        err instanceof Error ? err.message : 'Google sign-in could not be completed.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const isStaff = mode === 'staff-login';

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
        <div className="w-full max-w-md surface-card p-8">
          <div className="mb-6">
            <div className="w-10 h-10 rounded-full bg-[#7B93F0]/15 text-[#4E69D6] flex items-center justify-center mb-3">
              {isStaff ? <Lock className="w-5 h-5" /> : <UserCheck className="w-5 h-5" />}
            </div>
            <h1 className="text-2xl font-light text-[#14181F]">
              {isStaff ? (
                <>
                  Staff <span className="font-semibold">Login</span>
                </>
              ) : mode === 'register' ? (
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
                ? 'Sign in securely with your authorized clinic Google account.'
                : mode === 'register'
                ? 'Sign in with Google to activate your patient profile and book an appointment.'
                : 'Sign in with your Google account to view lab results and book appointments.'}
            </p>
          </div>

          {displayedError && (
            <div className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
              {displayedError}
            </div>
          )}

          <button
            type="button"
            disabled={submitting}
            onClick={() => handleGoogleLogin(isStaff ? 'staff' : 'patient')}
            className="w-full py-3 px-5 text-sm font-semibold text-white bg-[#14181F] hover:bg-[#262D38] disabled:opacity-50 rounded-full transition-colors cursor-pointer flex items-center justify-center gap-2.5"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>
              {submitting
                ? 'Signing in...'
                : isStaff
                ? 'Continue with Google (Staff)'
                : 'Continue with Google (Patient)'}
            </span>
          </button>

          <div className="mt-6 pt-5 border-t border-[#E5ECF4] flex items-center justify-between text-xs text-[#526071]">
            <button
              type="button"
              onClick={() => {
                setError(null);
                onClearExternalError?.();
                onNavigate(isStaff ? 'patient-login' : 'staff-login');
              }}
              className="text-[#4E69D6] hover:underline font-medium cursor-pointer"
            >
              {isStaff ? 'Patient? Go to Patient Portal' : 'Staff? Go to Staff Login'}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('home')}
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
