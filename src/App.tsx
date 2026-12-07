import React, { useEffect, useRef, useState } from 'react';
import { onIdTokenChanged, signOut } from 'firebase/auth';
import { auth } from './lib/firebase';
import {
  fetchBootstrapApi,
  setInMemoryAuthToken,
  syncSessionApi,
} from './lib/api';
import {
  DashboardSection,
  LabSubTab,
  MediTraceDatabase,
  PatientSubTab,
  UserAccount,
} from './types/meditrace';
import { HomePage } from './components/HomePage';
import { AuthPages } from './components/AuthPages';
import { PatientPortal } from './components/PatientPortal';
import { DashboardLayout } from './components/DashboardLayout';
import { HomeDashboard } from './components/HomeDashboard';
import { PatientsModule } from './components/PatientsModule';
import { LaboratoryModule } from './components/LaboratoryModule';
import { ReportsModule } from './components/ReportsModule';
import { StaffManagementModule } from './components/StaffManagementModule';

type PublicPage = 'home' | 'staff-login' | 'patient-login' | 'register';

export default function App() {
  const [db, setDb] = useState<MediTraceDatabase | null>(null);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [publicPage, setPublicPage] = useState<PublicPage>('home');
  const [activeSection, setActiveSection] = useState<DashboardSection>('home');
  const [patientSubTab, setPatientSubTab] = useState<PatientSubTab>('register');
  const [labSubTab, setLabSubTab] = useState<LabSubTab>('tests');

  const portalIntentRef = useRef<'staff' | 'patient'>('staff');

  useEffect(() => {
    const unsubscribe = onIdTokenChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setInMemoryAuthToken(null);
        setCurrentUser(null);
        setDb(null);
        setAuthLoading(false);
        return;
      }

      try {
        const token = await fbUser.getIdToken();
        setInMemoryAuthToken(token);
        const res = await syncSessionApi(portalIntentRef.current);
        setCurrentUser(res.user);
        setDb(res.db);
        setAuthError(null);
        setActiveSection('home');
        setPatientSubTab('register');
        setLabSubTab(res.user.role === 'LabTechnician' ? 'samples' : 'tests');
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to sign in.';
        setAuthError(message);
        setInMemoryAuthToken(null);
        setCurrentUser(null);
        setDb(null);
        await signOut(auth).catch(() => {});
      } finally {
        setAuthLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const handleSetPortalIntent = (intent: 'staff' | 'patient') => {
    portalIntentRef.current = intent;
  };

  const handleAuthComplete = (user: UserAccount, nextDb: MediTraceDatabase) => {
    setCurrentUser(user);
    setDb(nextDb);
    setAuthError(null);
    setActiveSection('home');
    setPatientSubTab('register');
    setLabSubTab(user.role === 'LabTechnician' ? 'samples' : 'tests');
  };

  const handleLogout = async () => {
    setInMemoryAuthToken(null);
    setCurrentUser(null);
    setDb(null);
    setAuthError(null);
    await signOut(auth).catch(() => {});
    setPublicPage('home');
  };

  const handleRefreshData = async () => {
    try {
      const res = await fetchBootstrapApi();
      setCurrentUser(res.user);
      setDb(res.db);
    } catch {
      // ignore transient refresh failure
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="surface-card px-8 py-6 text-sm font-medium text-[#526071]">
          Loading MediTrace...
        </div>
      </div>
    );
  }

  if (!currentUser || !db) {
    if (publicPage === 'home') {
      return (
        <HomePage
          onNavigate={(p) => {
            if (p === 'staff-login') portalIntentRef.current = 'staff';
            if (p === 'patient-login' || p === 'register') portalIntentRef.current = 'patient';
            setAuthError(null);
            setPublicPage(p);
          }}
        />
      );
    }
    return (
      <AuthPages
        mode={publicPage}
        externalError={authError}
        onClearExternalError={() => setAuthError(null)}
        onSetPortalIntent={handleSetPortalIntent}
        onAuthSuccess={handleAuthComplete}
        onNavigate={(p) => {
          if (p === 'staff-login') portalIntentRef.current = 'staff';
          if (p === 'patient-login' || p === 'register') portalIntentRef.current = 'patient';
          setAuthError(null);
          setPublicPage(p);
        }}
      />
    );
  }

  if (currentUser.role === 'Patient') {
    return (
      <PatientPortal
        db={db}
        user={currentUser}
        onUpdateDb={setDb}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <DashboardLayout
      user={currentUser}
      activeSection={activeSection}
      patientSubTab={patientSubTab}
      labSubTab={labSubTab}
      onSelectSection={(section) => setActiveSection(section)}
      onSelectPatientSubTab={(tab) => setPatientSubTab(tab)}
      onSelectLabSubTab={(tab) => setLabSubTab(tab)}
      onQuickSearchPatients={() => {
        setActiveSection('patients');
        setPatientSubTab('directory');
      }}
      onQuickRegisterPatient={() => {
        setActiveSection('patients');
        setPatientSubTab('register');
      }}
      onLogout={handleLogout}
      onResetDemoData={handleRefreshData}
    >
      {activeSection === 'home' && (
        <HomeDashboard
          db={db}
          role={currentUser.role}
          userName={currentUser.full_name}
          onUpdateDb={setDb}
          onNavigateSection={(section) => setActiveSection(section)}
        />
      )}
      {activeSection === 'patients' && (
        <PatientsModule
          db={db}
          user={currentUser}
          activeSubTab={patientSubTab}
          onChangeSubTab={setPatientSubTab}
          onUpdateDb={setDb}
        />
      )}
      {activeSection === 'laboratory' && (
        <LaboratoryModule
          db={db}
          user={currentUser}
          activeSubTab={labSubTab}
          onChangeSubTab={setLabSubTab}
          onUpdateDb={setDb}
        />
      )}
      {activeSection === 'reports' && currentUser.role === 'Administrator' && (
        <ReportsModule db={db} />
      )}
      {activeSection === 'staff' && currentUser.role === 'Administrator' && (
        <StaffManagementModule db={db} onUpdateDb={setDb} />
      )}
    </DashboardLayout>
  );
}
