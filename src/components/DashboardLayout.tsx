import React, { useState } from 'react';
import {
  BarChart3,
  Building2,
  Clock,
  FlaskConical,
  Home,
  LogOut,
  Menu,
  Plus,
  RotateCcw,
  Search,
  Users,
  UserCog,
  X,
} from 'lucide-react';
import {
  DashboardSection,
  LabSubTab,
  PatientSubTab,
  StaffRole,
  UserAccount,
} from '../types/meditrace';

interface DashboardLayoutProps {
  user: UserAccount;
  activeSection: DashboardSection;
  patientSubTab: PatientSubTab;
  labSubTab: LabSubTab;
  onSelectSection: (section: DashboardSection) => void;
  onSelectPatientSubTab: (tab: PatientSubTab) => void;
  onSelectLabSubTab: (tab: LabSubTab) => void;
  onQuickSearchPatients?: () => void;
  onQuickRegisterPatient?: () => void;
  onLogout: () => void;
  onResetDemoData: () => void;
  children: React.ReactNode;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  user,
  activeSection,
  patientSubTab,
  labSubTab,
  onSelectSection,
  onSelectPatientSubTab,
  onSelectLabSubTab,
  onQuickSearchPatients,
  onQuickRegisterPatient,
  onLogout,
  onResetDemoData,
  children,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const role = user.role as StaffRole;

  const canPatients = role === 'Administrator' || role === 'Receptionist' || role === 'Physician';
  const canTests = role === 'Administrator' || role === 'Physician';
  const canLabSamplesAndResults = role === 'Administrator' || role === 'LabTechnician';
  const canLab = canTests || canLabSamplesAndResults;
  const canReports = role === 'Administrator';
  const canStaff = role === 'Administrator';

  const closeMobile = () => setMobileOpen(false);

  const todayFormatted = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  const timeFormatted = new Date().toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#F8FAFD] border-r border-[#DCE4EE] w-64 px-4 py-6">
      {/* Logo at top */}
      <div className="flex items-center justify-between px-2">
        <button
          type="button"
          onClick={() => {
            onSelectSection('home');
            closeMobile();
          }}
          className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-[#14181F] cursor-pointer whitespace-nowrap"
        >
          <span className="w-9 h-9 rounded-full bg-white border border-[#DCE4EE] p-1 overflow-hidden flex items-center justify-center shrink-0">
            <img
              src="/assets/aistudio/c01a4dbf74c3b6eb322bab283757962b.jpg_8a129999.jpeg"
              alt="MediTrace logo"
              className="w-full h-full object-contain"
            />
          </span>
          <span>MediTrace</span>
        </button>
        <button
          type="button"
          onClick={closeMobile}
          className="lg:hidden p-1.5 text-[#526071] hover:text-[#14181F] cursor-pointer"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Generous vertical gap below the logo before Home */}
      <div className="h-14 shrink-0" />

      <nav className="flex-1 space-y-2 overflow-y-auto">
        {/* Home */}
        <button
          type="button"
          onClick={() => {
            onSelectSection('home');
            closeMobile();
          }}
          className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-full text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
            activeSection === 'home'
              ? 'bg-[#14181F] text-white shadow-sm'
              : 'bg-white/80 text-[#526071] border border-[#E2E8F0] hover:text-[#14181F] hover:bg-white'
          }`}
        >
          <Home className="w-4 h-4 shrink-0" />
          <span>Home</span>
        </button>

        {/* Patients */}
        {canPatients && (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => {
                onSelectSection('patients');
                closeMobile();
              }}
              className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-full text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeSection === 'patients'
                  ? 'bg-[#14181F] text-white shadow-sm'
                  : 'bg-white/80 text-[#526071] border border-[#E2E8F0] hover:text-[#14181F] hover:bg-white'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>Patients</span>
            </button>
            <div className="ml-5 pl-3 border-l border-[#D5DFEB] space-y-1">
              <button
                type="button"
                onClick={() => {
                  onSelectSection('patients');
                  onSelectPatientSubTab('register');
                  closeMobile();
                }}
                className={`w-full text-left px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeSection === 'patients' && patientSubTab === 'register'
                    ? 'text-[#14181F] bg-white border border-[#DCE4EE] font-semibold'
                    : 'text-[#64748B] hover:text-[#14181F]'
                }`}
              >
                Register Patient
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectSection('patients');
                  onSelectPatientSubTab('appointments');
                  closeMobile();
                }}
                className={`w-full text-left px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeSection === 'patients' && patientSubTab === 'appointments'
                    ? 'text-[#14181F] bg-white border border-[#DCE4EE] font-semibold'
                    : 'text-[#64748B] hover:text-[#14181F]'
                }`}
              >
                Appointments
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectSection('patients');
                  onSelectPatientSubTab('directory');
                  closeMobile();
                }}
                className={`w-full text-left px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeSection === 'patients' && patientSubTab === 'directory'
                    ? 'text-[#14181F] bg-white border border-[#DCE4EE] font-semibold'
                    : 'text-[#64748B] hover:text-[#14181F]'
                }`}
              >
                Directory &amp; History
              </button>
            </div>
          </div>
        )}

        {/* Laboratory */}
        {canLab && (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => {
                onSelectSection('laboratory');
                if (!canTests && labSubTab === 'tests') {
                  onSelectLabSubTab('samples');
                }
                closeMobile();
              }}
              className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-full text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeSection === 'laboratory'
                  ? 'bg-[#14181F] text-white shadow-sm'
                  : 'bg-white/80 text-[#526071] border border-[#E2E8F0] hover:text-[#14181F] hover:bg-white'
              }`}
            >
              <FlaskConical className="w-4 h-4 shrink-0" />
              <span>Laboratory</span>
            </button>
            <div className="ml-5 pl-3 border-l border-[#D5DFEB] space-y-1">
              {canTests && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectSection('laboratory');
                    onSelectLabSubTab('tests');
                    closeMobile();
                  }}
                  className={`w-full text-left px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    activeSection === 'laboratory' && labSubTab === 'tests'
                      ? 'text-[#14181F] bg-white border border-[#DCE4EE] font-semibold'
                      : 'text-[#64748B] hover:text-[#14181F]'
                  }`}
                >
                  Tests
                </button>
              )}
              {canLabSamplesAndResults && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSection('laboratory');
                      onSelectLabSubTab('samples');
                      closeMobile();
                    }}
                    className={`w-full text-left px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      activeSection === 'laboratory' && labSubTab === 'samples'
                        ? 'text-[#14181F] bg-white border border-[#DCE4EE] font-semibold'
                        : 'text-[#64748B] hover:text-[#14181F]'
                    }`}
                  >
                    Lab Samples
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSection('laboratory');
                      onSelectLabSubTab('results');
                      closeMobile();
                    }}
                    className={`w-full text-left px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      activeSection === 'laboratory' && labSubTab === 'results'
                        ? 'text-[#14181F] bg-white border border-[#DCE4EE] font-semibold'
                        : 'text-[#64748B] hover:text-[#14181F]'
                    }`}
                  >
                    Results
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* Reports */}
        {canReports && (
          <button
            type="button"
            onClick={() => {
              onSelectSection('reports');
              closeMobile();
            }}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-full text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeSection === 'reports'
                ? 'bg-[#14181F] text-white shadow-sm'
                : 'bg-white/80 text-[#526071] border border-[#E2E8F0] hover:text-[#14181F] hover:bg-white'
            }`}
          >
            <BarChart3 className="w-4 h-4 shrink-0" />
            <span>Reports</span>
          </button>
        )}

        {/* Staff Management */}
        {canStaff && (
          <button
            type="button"
            onClick={() => {
              onSelectSection('staff');
              closeMobile();
            }}
            className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-full text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeSection === 'staff'
                ? 'bg-[#14181F] text-white shadow-sm'
                : 'bg-white/80 text-[#526071] border border-[#E2E8F0] hover:text-[#14181F] hover:bg-white'
            }`}
          >
            <UserCog className="w-4 h-4 shrink-0" />
            <span>Staff Management</span>
          </button>
        )}
      </nav>

      {/* Account Footer */}
      <div className="pt-4 mt-4 border-t border-[#DCE4EE] space-y-3">
        <div className="px-2 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-[#14181F] text-white text-xs font-bold flex items-center justify-center shrink-0">
            {user.full_name
              .split(' ')
              .slice(0, 2)
              .map((w) => w[0])
              .join('')}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#14181F] truncate">{user.full_name}</p>
            <p className="text-[11px] text-[#64748B]">{user.role}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onLogout}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#14181F] bg-white border border-[#DCE4EE] hover:bg-[#EDF2F7] rounded-full transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
          <button
            type="button"
            onClick={onResetDemoData}
            title="Refresh clinic data"
            className="p-2 text-[#526071] hover:text-[#14181F] bg-white border border-[#DCE4EE] hover:bg-[#EDF2F7] rounded-full transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:block fixed inset-y-0 left-0 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print lg:hidden fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-[#14181F]/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-50 h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0 print-full">
        {/* Top Reference Header Bar */}
        <header className="no-print sticky top-0 z-20 bg-[#000000]/85 backdrop-blur-md h-18 px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#526071] hover:text-[#14181F] cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-4 text-xs text-[#526071]">
              <div className="flex items-center gap-2 bg-white/90 border border-[#DCE4EE] rounded-full px-3.5 py-1.5">
                <Building2 className="w-3.5 h-3.5 text-[#526071]" />
                <span>Clinic</span>
                <strong className="text-[#14181F] font-semibold">MediTrace Main</strong>
              </div>
              <div className="flex items-center gap-2 bg-white/90 border border-[#DCE4EE] rounded-full px-3.5 py-1.5 font-mono-tabular">
                <Clock className="w-3.5 h-3.5 text-[#526071]" />
                <span>{todayFormatted} · {timeFormatted}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {canPatients && onQuickSearchPatients && (
              <button
                type="button"
                onClick={onQuickSearchPatients}
                className="inline-flex items-center gap-2 bg-white border border-[#DCE4EE] hover:border-[#14181F] text-[#526071] hover:text-[#14181F] rounded-full px-4 py-2 text-xs font-medium transition-colors cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Search patients, history...</span>
                <span className="md:hidden">Search</span>
              </button>
            )}
            {canPatients && onQuickRegisterPatient && (
              <button
                type="button"
                onClick={onQuickRegisterPatient}
                className="inline-flex items-center gap-1.5 bg-[#14181F] hover:bg-[#262D38] text-white rounded-full px-4 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Register Patient</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 px-6 pb-10 pt-2 lg:px-8 max-w-[1440px] w-full mx-auto print-full">
          {children}
        </main>
      </div>
    </div>
  );
};
