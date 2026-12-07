import React, { useState } from 'react';
import { CalendarCheck2, FlaskConical, FileText, Network, ArrowRight } from 'lucide-react';

interface HomePageProps {
  onNavigate: (page: 'staff-login' | 'patient-login' | 'register') => void;
}

const FEATURES = [
  {
    icon: CalendarCheck2,
    title: 'Smart booking',
    desc: 'Organized patient registration, phone scheduling, and walk-in clinic intake.',
  },
  {
    icon: FlaskConical,
    title: 'Sample tracking',
    desc: 'Track laboratory specimens with unique barcodes from collection through analysis.',
  },
  {
    icon: FileText,
    title: 'Online results',
    desc: 'Secure patient portal access to completed laboratory reports and reference ranges.',
  },
  {
    icon: Network,
    title: 'Connected records',
    desc: 'Every visit diagnosis, test order, and lab result linked inside one patient record.',
  },
];

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const [imgError, setImgError] = useState(false);

  return (
    <div className="min-h-screen flex flex-col text-[#14181F]">
      {/* Top Bar: Left Logo, Right About Us & Login */}
      <header className="sticky top-0 z-20 bg-[#EDF2F7]/85 backdrop-blur-md border-b border-[#DCE4EE]">
        <div className="max-w-7xl mx-auto px-6 h-18 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-[#14181F] whitespace-nowrap shrink-0"
          >
            <span className="w-9 h-9 rounded-full bg-white border border-[#DCE4EE] p-1 overflow-hidden flex items-center justify-center shrink-0">
              <img
                src="/assets/aistudio/c01a4dbf74c3b6eb322bab283757962b.jpg_8a129999.jpeg"
                alt="MediTrace logo"
                className="w-full h-full object-contain"
              />
            </span>
            <span>MediTrace</span>
          </a>

          <nav className="flex items-center gap-7">
            <a
              href="#about"
              className="text-sm font-medium text-[#526071] hover:text-[#14181F] transition-colors whitespace-nowrap shrink-0"
            >
              About Us
            </a>
            <button
              type="button"
              onClick={() => onNavigate('staff-login')}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#14181F] hover:bg-[#262D38] rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Login
            </button>
          </nav>
        </div>
      </header>

      {/* Main Website Content */}
      <main id="top" className="flex-1">
        {/* Hero Section: Text + 2 Buttons on Left, Real Clinical Lab Photo on Right */}
        <section className="max-w-7xl mx-auto px-6 pt-12 pb-14 lg:pt-16 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-semibold tracking-wider text-[#5B76E8] uppercase mb-3">
                Whole-Person Clinic &amp; Laboratory Care
              </p>
              <h1
                className="text-4xl sm:text-5xl lg:text-[3.5rem] font-light tracking-tight text-[#14181F] leading-[1.08] mb-5"
                style={{ textWrap: 'balance' }}
              >
                Better care.{' '}
                <span className="font-semibold text-[#14181F]">Connected records.</span>
              </h1>
              <p className="text-base sm:text-lg text-[#526071] leading-relaxed max-w-xl mb-8">
                A calm, unified clinical system for patient intake, phone and walk-in
                appointments, specimen barcodes, and verified diagnostic lab reports.
              </p>

              {/* Two primary action buttons: Staff Login & Patient Login */}
              <div className="flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => onNavigate('staff-login')}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#14181F] hover:bg-[#262D38] rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Staff login</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('patient-login')}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-[#14181F] bg-white border border-[#D4DDE8] hover:border-[#14181F] rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Patient login</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[300px] lg:min-h-[430px] rounded-[26px] overflow-hidden border border-[#DCE4EE] bg-white p-2 shadow-[0_12px_36px_rgba(15,23,42,0.06)]">
                {!imgError ? (
                  <img
                    src="/src/assets/images/hero_clinic_lab_1796558996814.jpg"
                    alt="Modern MediTrace clinical reception and diagnostic laboratory workstation"
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className="w-full h-full object-cover rounded-[20px]"
                  />
                ) : (
                  <div className="w-full h-full rounded-[20px] flex flex-col items-center justify-center p-10 next-up-gradient text-white text-center">
                    <FlaskConical className="w-12 h-12 mb-3" />
                    <p className="font-semibold">MediTrace Clinical &amp; Lab Operations</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 4 Feature Boxes (No stats strip below them) */}
        <section className="max-w-7xl mx-auto px-6 pb-16">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {FEATURES.map((feat, idx) => {
              const Icon = feat.icon;
              const isWarm = idx === 1 || idx === 3;
              return (
                <div
                  key={feat.title}
                  className="surface-card p-6 transition-transform duration-150 hover:-translate-y-0.5"
                >
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center mb-4 ${
                      isWarm
                        ? 'bg-[#D96B43]/12 text-[#C4552D]'
                        : 'bg-[#7B93F0]/15 text-[#4E69D6]'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <h2 className="text-base font-bold text-[#14181F] mb-1.5">
                    {feat.title}
                  </h2>
                  <p className="text-sm text-[#526071] leading-relaxed">
                    {feat.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* About Us Section */}
        <section id="about" className="max-w-7xl mx-auto px-6 pb-16">
          <div className="surface-card p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold tracking-wider text-[#D96B43] uppercase mb-2">
                About MediTrace
              </p>
              <h2 className="text-2xl sm:text-3xl font-light text-[#14181F] tracking-tight mb-4">
                One connected workflow from{' '}
                <span className="font-semibold">front desk to laboratory bench.</span>
              </h2>
              <p className="text-[#526071] leading-relaxed mb-4">
                MediTrace replaces disconnected paper slips and manual sample naming errors.
                When reception registers a patient or books a consultation, the physician
                records diagnoses and orders diagnostic tests directly against that visit.
              </p>
              <p className="text-[#526071] leading-relaxed">
                Every lab order automatically generates a tracked specimen barcode so technicians
                can verify collection, log results safely, and publish verified reports for clinicians
                and patients.
              </p>
            </div>
            <div className="lg:col-span-5 next-up-gradient rounded-[20px] p-7 text-white space-y-5">
              <div>
                <h3 className="text-lg font-semibold">New Patient?</h3>
                <p className="text-sm text-white/90 mt-1 leading-relaxed">
                  Register your profile and reserve a 30-minute consultation slot online to receive your Patient ID.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('register')}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-[#14181F] hover:bg-[#262D38] rounded-full transition-colors cursor-pointer"
                >
                  Register &amp; Book
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('patient-login')}
                  className="px-5 py-2.5 text-sm font-semibold text-[#14181F] bg-white/95 hover:bg-white rounded-full transition-colors cursor-pointer"
                >
                  Patient Portal
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#DCE4EE] py-6 px-6 text-center text-xs text-[#6B7A8C]">
        MediTrace · Clinic Appointment &amp; Laboratory Sample Tracking System
      </footer>
    </div>
  );
};
