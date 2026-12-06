import React, { useEffect, useState } from 'react';
import {
  DashboardSection,
  LabSubTab,
  MediTraceDatabase,
  PatientSubTab,
  UserAccount,
} from './types/meditrace';
import {
  createSeedDatabase,
  loadDatabase,
  saveDatabase,
} from './data/meditraceStore';
import { HomePage } from './components/HomePage';
import { AuthPages } from './components/AuthPages';
import { PatientPortal } from './components/PatientPortal';
import { DashboardLayout } from './components/DashboardLayout';
import { HomeDashboard } from './components/HomeDashboard';
import { PatientsModule } from './components/PatientsModule';
import { LaboratoryModule } from './components/LaboratoryModule';
import { ReportsModule } from './components/ReportsModule';
import { StaffManagementModule } from './components/StaffManagementModule';

type PublicPage = 'home' | 'staff-login' | 'patient-login' | 'forgot' | 'register';

const SESSION_KEY = 'meditrace_session_user_id';

export default function App() {
  const [db, setDb] = useState<MediTraceDatabase>(() => loadDatabase());
  const [currentUserId, setCurrentUserId] = useState<number | null>(() => {
    try {
      const saved = localStorage.getItem(SESSION_KEY);
      return saved ? Number(saved) : null;
    } catch {
      return null;
    }
  });
  const [publicPage, setPublicPage] = useState<PublicPage>('home');
  const [activeSection, setActiveSection] = useState<DashboardSection>('home');
  const [patientSubTab, setPatientSubTab] = useState<PatientSubTab>('register');
  const [labSubTab, setLabSubTab] = useState<LabSubTab>('tests');

  useEffect(() => {
    saveDatabase(db);
  }, [db]);

  const currentUser: UserAccount | undefined = currentUserId
    ? db.users.find((u) => u.user_id === currentUserId && u.is_active)
    : undefined;

  const handleLoginSuccess = (user: UserAccount) => {
    setCurrentUserId(user.user_id);
    try {
      localStorage.setItem(SESSION_KEY, String(user.user_id));
    } catch {
      // ignore storage errors
    }
    setActiveSection('home');
    setPatientSubTab('register');
    setLabSubTab(user.role === 'LabTechnician' ? 'samples' : 'tests');
  };

  const handleLogout = () => {
    setCurrentUserId(null);
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore storage errors
    }
    setPublicPage('home');
  };

  const handleResetDemoData = () => {
    const fresh = createSeedDatabase();
    setDb(fresh);
    saveDatabase(fresh);
  };

  if (!currentUser) {
    if (publicPage === 'home') {
      return <HomePage onNavigate={(p) => setPublicPage(p)} />;
    }
    return (
      <AuthPages
        mode={publicPage}
        db={db}
        onUpdateDb={setDb}
        onLoginSuccess={handleLoginSuccess}
        onNavigate={(p) => setPublicPage(p)}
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
      onResetDemoData={handleResetDemoData}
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
