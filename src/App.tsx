import React, { useState } from 'react';
import {
  fetchBootstrapApi,
  setInMemoryAuthToken,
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
  const [authError, setAuthError] = useState<string | null>(null);
  const [publicPage, setPublicPage] = useState<PublicPage>('home');
  const [activeSection, setActiveSection] = useState<DashboardSection>('home');
  const [patientSubTab, setPatientSubTab] = useState<PatientSubTab>('register');
  const [labSubTab, setLabSubTab] = useState<LabSubTab>('tests');

  const handleAuthComplete = (user: UserAccount, nextDb: MediTraceDatabase) => {
    setCurrentUser(user);
    setDb(nextDb);
    setAuthError(null);
    setActiveSection('home');
    setPatientSubTab('register');
    setLabSubTab(user.role === 'LabTechnician' ? 'samples' : 'tests');
  };

  const handleLogout = () => {
    setInMemoryAuthToken(null);
    setCurrentUser(null);
    setDb(null);
    setAuthError(null);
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

  if (!currentUser || !db) {
    if (publicPage === 'home') {
      return (
        <HomePage
          onNavigate={(p) => {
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
        onAuthSuccess={handleAuthComplete}
        onNavigate={(p) => {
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
