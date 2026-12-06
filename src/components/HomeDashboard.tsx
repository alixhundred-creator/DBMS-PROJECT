import React, { useMemo, useState } from 'react';
import { ArrowRight, CalendarDays, LineChart, Stethoscope, TrendingUp } from 'lucide-react';
import { AppointmentStatus, DashboardSection, MediTraceDatabase, StaffRole } from '../types/meditrace';

interface HomeDashboardProps {
  db: MediTraceDatabase;
  role: StaffRole;
  userName: string;
  onUpdateDb: (nextDb: MediTraceDatabase) => void;
  onNavigateSection: (section: DashboardSection) => void;
}

const WEEKDAYS = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const HOURS = ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00'];

function monthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'short' });
}

function getLastNMonths(n: number): string[] {
  const res: string[] = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    res.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return res;
}

function getLastNDays(n: number): { iso: string; label: string }[] {
  const res: { iso: string; label: string }[] = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    res.push({
      iso: d.toISOString().slice(0, 10),
      label: d.toLocaleDateString('en-US', { day: '2-digit', month: 'short' }),
    });
  }
  return res;
}

function timeToPercent(timeStr: string): number {
  const [hh, mm] = timeStr.split(':').map(Number);
  const mins = (hh || 9) * 60 + (mm || 0);
  const start = 9 * 60;
  const end = 18 * 60;
  return Math.max(0, Math.min(86, ((mins - start) / (end - start)) * 100));
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  db,
  role,
  userName,
  onUpdateDb,
  onNavigateSection,
}) => {
  const [timeframe, setTimeframe] = useState<'Today' | 'Week' | 'Month'>('Today');
  const [scheduleFilter, setScheduleFilter] = useState<'ALL' | 'Walk-in' | 'Call'>('ALL');
  const [apptMode, setApptMode] = useState<'daily' | 'monthly'>('daily');
  const [selectedStemIdx, setSelectedStemIdx] = useState<number>(5);

  const today = new Date().toISOString().slice(0, 10);
  const greetingName = userName.replace('Clinic ', '').split(' ')[0] || userName;
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  // 4 Core KPI Stats
  const totalPatients = db.patients.length;
  const appointmentsToday = db.appointments.filter((a) => a.appointment_date === today).length;
  const samplesInLab = db.samples.filter(
    (s) => s.status === 'Pending Collection' || s.status === 'Collected' || s.status === 'In Progress'
  ).length;
  const resultsReported = db.results.length;

  // Today's Schedule + Next Up Patient
  const scheduleAppointments = useMemo(() => {
    const base = db.appointments.filter((a) => {
      if (timeframe === 'Today') return a.appointment_date === today || a.status === 'Checked-In' || a.status === 'Scheduled';
      return a.status !== 'Cancelled';
    });
    const filtered =
      scheduleFilter === 'ALL'
        ? base
        : base.filter((a) => a.booking_source === scheduleFilter);
    return filtered.slice(0, 9);
  }, [db.appointments, timeframe, today, scheduleFilter]);

  const nextUpAppt = useMemo(() => {
    return (
      db.appointments.find((a) => a.status === 'Checked-In') ||
      db.appointments.find((a) => a.status === 'Scheduled') ||
      db.appointments[0]
    );
  }, [db.appointments]);

  const nextUpPatient = nextUpAppt
    ? db.patients.find((p) => p.patient_id === nextUpAppt.patient_id)
    : undefined;
  const nextUpDoctor = nextUpAppt
    ? db.physicians.find((d) => d.physician_id === nextUpAppt.physician_id)
    : undefined;

  const handleQuickSeatOrComplete = () => {
    if (!nextUpAppt) return;
    const nextStatus: AppointmentStatus =
      nextUpAppt.status === 'Scheduled' ? 'Checked-In' : 'Completed';
    onUpdateDb({
      ...db,
      appointments: db.appointments.map((a) =>
        a.appointment_id === nextUpAppt.appointment_id ? { ...a, status: nextStatus } : a
      ),
    });
  };

  // 1. Daily / Monthly Appointments (Lollipop Stem Chart)
  const dailySeries = useMemo(() => {
    return getLastNDays(7).map((d) => ({
      label: d.iso.slice(8, 10),
      fullLabel: d.iso,
      value: db.appointments.filter(
        (a) => a.appointment_date === d.iso && a.status !== 'Cancelled'
      ).length,
    }));
  }, [db.appointments]);

  const monthlySeries = useMemo(() => {
    return getLastNMonths(6).map((ym) => ({
      label: formatMonthLabel(ym),
      fullLabel: ym,
      value: db.appointments.filter(
        (a) => monthKey(a.appointment_date) === ym && a.status !== 'Cancelled'
      ).length,
    }));
  }, [db.appointments]);

  const activeStemSeries = apptMode === 'daily' ? dailySeries : monthlySeries;
  const maxStemVal = Math.max(1, ...activeStemSeries.map((s) => s.value));
  const safeStemIdx = Math.min(selectedStemIdx, activeStemSeries.length - 1);
  const totalSeriesAppts = activeStemSeries.reduce((sum, s) => sum + s.value, 0);

  // 2. Most Requested Lab Tests (Barcode Tick Utilization Chart)
  const labTestsStats = useMemo(() => {
    const totalOrders = Math.max(1, db.orders.length);
    return db.testTypes
      .map((t) => {
        const count = db.orders.filter((o) => o.test_type_id === t.test_type_id).length;
        const sharePct = Math.round((count / totalOrders) * 100);
        return {
          id: t.test_type_id,
          shortName: t.test_name.split('(')[0].trim().split(' ').slice(0, 2).join(' '),
          fullName: t.test_name,
          count,
          sharePct,
        };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);
  }, [db.testTypes, db.orders]);

  const labCompletionRate = useMemo(() => {
    if (db.orders.length === 0) return 0;
    const completed = db.orders.filter((o) => o.status === 'Completed').length;
    return Math.round((completed / db.orders.length) * 100);
  }, [db.orders]);

  // 3. Doctor Performance & Clinical KPIs Radar Chart
  const doctorMetrics = useMemo(() => {
    return db.physicians.map((doc) => {
      const visits = db.appointments.filter(
        (a) => a.physician_id === doc.physician_id && a.status !== 'Cancelled'
      ).length;
      const completed = db.appointments.filter(
        (a) => a.physician_id === doc.physician_id && a.status === 'Completed'
      ).length;
      const tests = db.orders.filter((o) => o.physician_id === doc.physician_id).length;
      return {
        id: doc.physician_id,
        name: doc.full_name,
        specialization: doc.specialization,
        visits,
        completed,
        tests,
      };
    });
  }, [db.physicians, db.appointments, db.orders]);

  const radarAxes = useMemo(() => {
    const totalAppts = Math.max(1, db.appointments.length);
    const completedAppts = db.appointments.filter((a) => a.status === 'Completed').length;
    const walkIns = db.appointments.filter((a) => a.booking_source === 'Walk-in').length;
    const orderRate = Math.min(100, Math.round((db.orders.length / totalAppts) * 100));
    const completionPct = Math.round((completedAppts / totalAppts) * 100);
    const resultPct = db.orders.length
      ? Math.round((db.results.length / db.orders.length) * 100)
      : 80;
    const walkInPct = Math.min(100, Math.max(45, Math.round((walkIns / totalAppts) * 150)));
    const growthPct = Math.min(100, Math.max(55, db.patients.length * 10));

    return [
      { label: 'Completed', value: Math.max(50, completionPct) },
      { label: 'Results', value: Math.max(50, resultPct) },
      { label: 'Lab Orders', value: Math.max(45, orderRate) },
      { label: 'Walk-ins', value: walkInPct },
      { label: 'Growth', value: growthPct },
    ];
  }, [db]);

  const radarSize = 210;
  const radarCenter = radarSize / 2;
  const radarRadius = 70;
  const radarPoints = radarAxes.map((axis, i) => {
    const angle = (Math.PI * 2 * i) / radarAxes.length - Math.PI / 2;
    const r = (axis.value / 100) * radarRadius;
    const tx = radarCenter + Math.cos(angle) * (radarRadius * 0.82);
    const ty = radarCenter + Math.sin(angle) * (radarRadius * 0.82);
    const lx = radarCenter + Math.cos(angle) * (radarRadius + 24);
    const ly = radarCenter + Math.sin(angle) * (radarRadius + 24);
    return {
      ...axis,
      x: radarCenter + Math.cos(angle) * r,
      y: radarCenter + Math.sin(angle) * r,
      tx,
      ty,
      lx,
      ly,
    };
  });

  // 4. Patient Growth Statistics & 5. Revenue Trends
  const patientGrowth = useMemo(() => {
    const months = getLastNMonths(6);
    let running = db.patients.filter((p) => monthKey(p.registered_at) < months[0]).length;
    return months.map((ym) => {
      const added = db.patients.filter((p) => monthKey(p.registered_at) === ym).length;
      running += added;
      return {
        ym,
        label: formatMonthLabel(ym),
        added,
        cumulative: running,
      };
    });
  }, [db.patients]);

  const revenueTrends = useMemo(() => {
    const priceMap = new Map(db.testTypes.map((t) => [t.test_type_id, t.price]));
    return getLastNMonths(6).map((ym) => ({
      ym,
      label: formatMonthLabel(ym),
      total: db.orders
        .filter((o) => monthKey(o.ordered_at) === ym && o.status !== 'Cancelled')
        .reduce((sum, o) => sum + (priceMap.get(o.test_type_id) ?? 0), 0),
    }));
  }, [db.orders, db.testTypes]);

  const totalRevenue = revenueTrends.reduce((s, r) => s + r.total, 0);
  const maxRevenue = Math.max(500, ...revenueTrends.map((r) => r.total));
  const maxGrowth = Math.max(1, ...patientGrowth.map((p) => p.cumulative));

  // Growth SVG curve
  const gw = 360;
  const gh = 110;
  const growthCoords = patientGrowth.map((pt, i) => ({
    ...pt,
    x: 20 + (i * (gw - 40)) / Math.max(1, patientGrowth.length - 1),
    y: gh - 18 - (pt.cumulative / maxGrowth) * (gh - 36),
  }));
  const growthPath = growthCoords
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const growthArea =
    growthCoords.length > 0
      ? `${growthPath} L ${growthCoords[growthCoords.length - 1].x.toFixed(1)} ${gh - 18} L ${growthCoords[0].x.toFixed(1)} ${gh - 18} Z`
      : '';

  return (
    <div className="space-y-6">
      {/* Greeting & Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
        <h1 className="text-3xl sm:text-4xl font-light tracking-tight text-[#14181F]">
          {greeting}, <span className="text-[#8492A6]">{greetingName}</span>
        </h1>

        <div className="flex flex-wrap items-center gap-3">
          {/* Active Doctors Stack */}
          <div className="hidden md:flex items-center gap-2.5 bg-white/90 border border-[#DCE4EE] rounded-full pl-2 pr-4 py-1.5">
            <div className="flex -space-x-2">
              {db.physicians.slice(0, 3).map((d, i) => (
                <span
                  key={d.physician_id}
                  className={`w-6 h-6 rounded-full border-2 border-white text-[10px] font-bold flex items-center justify-center text-white ${
                    i === 0 ? 'bg-[#14181F]' : i === 1 ? 'bg-[#5B76E8]' : 'bg-[#D96B43]'
                  }`}
                >
                  {d.full_name.replace('Dr. ', '').slice(0, 1)}
                </span>
              ))}
            </div>
            <span className="text-xs font-medium text-[#526071]">
              {db.physicians.filter((p) => p.is_active).length} doctors on shift
            </span>
          </div>

          {/* Segmented Timeframe Pill */}
          <div className="flex items-center gap-1 p-1 bg-white border border-[#DCE4EE] rounded-full">
            {(['Today', 'Week', 'Month'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTimeframe(t)}
                className={`px-4 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                  timeframe === t
                    ? 'bg-[#14181F] text-white'
                    : 'text-[#526071] hover:text-[#14181F]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4 Core KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Patients', value: totalPatients, note: 'Registered profiles' },
          { label: 'Appointments Today', value: appointmentsToday, note: today },
          { label: 'Samples in Lab', value: samplesInLab, note: 'Pending / processing' },
          { label: 'Results Reported', value: resultsReported, note: 'Verified lab reports' },
        ].map((kpi) => (
          <div key={kpi.label} className="surface-card px-5 py-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#64748B]">{kpi.label}</p>
              <p className="text-2xl sm:text-3xl font-light text-[#14181F] font-mono-tabular mt-1">
                {kpi.value}
              </p>
            </div>
            <span className="text-[11px] font-mono-tabular text-[#8492A6] text-right">
              {kpi.note}
            </span>
          </div>
        ))}
      </section>

      {/* Top Full-Width Bento Card: Today's Schedule (mirrors reference screenshot top panel) */}
      <section className="surface-card p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setScheduleFilter('ALL')}
              className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                scheduleFilter === 'ALL'
                  ? 'bg-[#F1F5F9] text-[#14181F] border border-[#DCE4EE]'
                  : 'text-[#64748B] hover:text-[#14181F]'
              }`}
            >
              <span>Today&apos;s schedule</span>
              <span className="px-1.5 py-0.5 rounded-full bg-[#14181F] text-white text-[10px] font-mono-tabular">
                {scheduleAppointments.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setScheduleFilter('Walk-in')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                scheduleFilter === 'Walk-in'
                  ? 'bg-[#14181F] text-white'
                  : 'text-[#64748B] bg-[#F8FAFC] border border-[#E2E8F0] hover:text-[#14181F]'
              }`}
            >
              Walk-ins ({db.appointments.filter((a) => a.booking_source === 'Walk-in').length})
            </button>
            <button
              type="button"
              onClick={() => setScheduleFilter('Call')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                scheduleFilter === 'Call'
                  ? 'bg-[#14181F] text-white'
                  : 'text-[#64748B] bg-[#F8FAFC] border border-[#E2E8F0] hover:text-[#14181F]'
              }`}
            >
              Call bookings ({db.appointments.filter((a) => a.booking_source === 'Call').length})
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs text-[#64748B]">
            <span className="px-2.5 py-1 rounded-full bg-[#14181F] text-white font-medium">
              All {scheduleAppointments.length}
            </span>
            <span className="hidden sm:inline px-2.5 py-1 rounded-full bg-[#F8FAFC] border border-[#E2E8F0]">
              Scheduled {db.appointments.filter((a) => a.status === 'Scheduled').length}
            </span>
            <span className="hidden sm:inline px-2.5 py-1 rounded-full bg-[#F8FAFC] border border-[#E2E8F0]">
              In clinic {db.appointments.filter((a) => a.status === 'Checked-In').length}
            </span>
            <span className="hidden sm:inline px-2.5 py-1 rounded-full bg-[#F8FAFC] border border-[#E2E8F0]">
              Completed {db.appointments.filter((a) => a.status === 'Completed').length}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Featured Periwinkle-to-Blush Card ("Patients Today / Next Up") */}
          <div className="lg:col-span-4 flex flex-col justify-between">
            <div className="flex items-center gap-2 mb-3 px-1">
              <CalendarDays className="w-4 h-4 text-[#526071]" />
              <div>
                <p className="text-sm font-bold text-[#14181F]">Patients Today</p>
                <p className="text-[11px] text-[#64748B]">
                  {scheduleAppointments.length} active visits · {db.physicians.length} doctors
                </p>
              </div>
            </div>

            {nextUpAppt && nextUpPatient ? (
              <div className="next-up-gradient rounded-[20px] p-6 text-white flex-1 flex flex-col justify-between min-h-[200px]">
                <div>
                  <p className="text-[11px] font-semibold tracking-wider uppercase text-white/85 font-mono-tabular">
                    NEXT UP · {nextUpAppt.start_time} · {nextUpAppt.booking_source}
                  </p>
                  <h3 className="text-2xl font-semibold mt-2 tracking-tight">
                    {nextUpPatient.first_name} {nextUpPatient.last_name}
                  </h3>
                  <p className="text-xs text-white/90 mt-1">
                    {nextUpAppt.reason || 'Consultation'} · {nextUpDoctor?.full_name}
                  </p>
                </div>

                <div className="pt-5 flex items-center justify-between gap-2">
                  {role !== 'LabTechnician' ? (
                    <button
                      type="button"
                      onClick={handleQuickSeatOrComplete}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#14181F] hover:bg-[#262D38] text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <span>
                        {nextUpAppt.status === 'Scheduled' ? 'Check-in' : 'Complete'}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onNavigateSection('laboratory')}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#14181F] text-white text-xs font-semibold cursor-pointer"
                    >
                      <span>Open Lab</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <span className="text-xs font-medium bg-white/20 backdrop-blur-sm px-3 py-1 rounded-full">
                    {nextUpAppt.status}
                  </span>
                </div>
              </div>
            ) : (
              <div className="next-up-gradient rounded-[20px] p-6 text-white flex items-center justify-center min-h-[200px]">
                <p className="text-sm font-medium">No queued patients.</p>
              </div>
            )}
          </div>

          {/* Right Physician Hourly Schedule Timeline */}
          <div className="lg:col-span-8 overflow-x-auto">
            <div className="min-w-[600px] relative">
              {/* Time header */}
              <div className="grid grid-cols-10 pl-32 pb-2 border-b border-[#E5ECF4] text-[11px] font-mono-tabular text-[#8492A6]">
                {HOURS.map((h) => (
                  <div key={h} className="text-left">
                    {h}
                  </div>
                ))}
              </div>

              {/* Live coral vertical marker at ~11:30 */}
              <div
                className="absolute top-6 bottom-0 w-px bg-[#D96B43]/70 z-10 pointer-events-none"
                style={{ left: 'calc(8rem + 28%)' }}
              >
                <span className="absolute -top-5 -translate-x-1/2 px-1.5 py-0.5 rounded bg-[#D96B43] text-white text-[10px] font-mono-tabular font-semibold">
                  Live
                </span>
              </div>

              {/* Physician rows */}
              <div className="divide-y divide-[#EEF2F7]">
                {db.physicians.map((doc) => {
                  const docAppts = scheduleAppointments
                    .filter((a) => a.physician_id === doc.physician_id)
                    .slice(0, 3);
                  return (
                    <div key={doc.physician_id} className="flex items-center py-4 min-h-[68px]">
                      <div className="w-32 pr-3 shrink-0">
                        <p className="text-xs font-bold text-[#14181F] truncate">
                          {doc.full_name}
                        </p>
                        <p className="text-[11px] text-[#8492A6] truncate">
                          {doc.specialization}
                        </p>
                      </div>
                      <div className="flex-1 relative h-12">
                        {docAppts.length === 0 ? (
                          <div className="h-full flex items-center">
                            <span className="text-[11px] text-[#94A3B8] border border-dashed border-[#DCE4EE] rounded-xl px-3 py-1.5">
                              + Open slots available
                            </span>
                          </div>
                        ) : (
                          docAppts.map((appt, idx) => {
                            const pat = db.patients.find((p) => p.patient_id === appt.patient_id);
                            const leftPct = Math.min(72, Math.max(idx * 26, timeToPercent(appt.start_time)));
                            const isDark = appt.status === 'Checked-In';
                            const isPeriwinkle = appt.status === 'Scheduled';
                            return (
                              <div
                                key={appt.appointment_id}
                                style={{ left: `${leftPct}%` }}
                                className={`absolute top-0 bottom-0 w-44 rounded-xl px-3 py-1.5 flex flex-col justify-center border transition-transform hover:z-20 ${
                                  isDark
                                    ? 'bg-[#14181F] text-white border-[#14181F]'
                                    : isPeriwinkle
                                    ? 'bg-[#8FA6F6]/30 text-[#14181F] border-[#8FA6F6]/60'
                                    : 'bg-white text-[#14181F] border-[#DCE4EE]'
                                }`}
                              >
                                <p className="text-xs font-semibold truncate">
                                  {pat ? `${pat.first_name} ${pat.last_name}` : 'Patient'}
                                </p>
                                <p
                                  className={`text-[10px] truncate ${
                                    isDark ? 'text-white/75' : 'text-[#64748B]'
                                  }`}
                                >
                                  {appt.start_time} · {appt.reason || appt.status}
                                </p>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Middle 3-Column Bento Analytics Grid (exact composition of reference screenshot) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 1. Daily / Monthly Appointments Lollipop Stem Chart (mirrors Production card) */}
        <div className="lg:col-span-4 surface-card p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#526071]" />
                <div>
                  <h2 className="text-sm font-bold text-[#14181F]">Appointments</h2>
                  <p className="text-[11px] text-[#64748B]">
                    {apptMode === 'daily' ? 'Last 7 days intake' : 'Last 6 months trend'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 p-0.5 bg-[#F1F5F9] rounded-full">
                <button
                  type="button"
                  onClick={() => setApptMode('daily')}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-full cursor-pointer ${
                    apptMode === 'daily' ? 'bg-[#14181F] text-white' : 'text-[#64748B]'
                  }`}
                >
                  Daily
                </button>
                <button
                  type="button"
                  onClick={() => setApptMode('monthly')}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-full cursor-pointer ${
                    apptMode === 'monthly' ? 'bg-[#14181F] text-white' : 'text-[#64748B]'
                  }`}
                >
                  Monthly
                </button>
              </div>
            </div>

            <div className="mt-5 flex items-baseline gap-2.5">
              <span className="text-4xl font-light text-[#14181F] font-mono-tabular">
                {totalSeriesAppts}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#7B93F0]/18 text-[#4E69D6] text-[11px] font-semibold">
                {apptMode === 'daily' ? 'visits / 7d' : 'visits / 6m'}
              </span>
            </div>
          </div>

          {/* Lollipop Stem Chart */}
          <div className="mt-6 pt-6 flex items-end justify-between gap-2 h-40">
            {activeStemSeries.map((pt, idx) => {
              const heightPct = Math.max(18, Math.round((pt.value / maxStemVal) * 100));
              const isSelected = idx === safeStemIdx;
              return (
                <button
                  key={`${apptMode}-${pt.fullLabel}`}
                  type="button"
                  onClick={() => setSelectedStemIdx(idx)}
                  className="flex-1 flex flex-col items-center justify-end h-full group cursor-pointer"
                >
                  <div className="relative flex-1 w-full flex flex-col items-center justify-end">
                    {isSelected && (
                      <span className="mb-1.5 px-2 py-0.5 rounded-full bg-[#14181F] text-white text-[10px] font-mono-tabular font-semibold whitespace-nowrap">
                        {pt.value} visits
                      </span>
                    )}
                    <div
                      className={`w-2.5 h-2.5 rounded-full border-2 transition-colors ${
                        isSelected
                          ? 'bg-[#14181F] border-[#14181F]'
                          : 'bg-white border-[#8EA4F6] group-hover:border-[#14181F]'
                      }`}
                    />
                    <div
                      className={`w-0.5 transition-all ${
                        isSelected ? 'bg-[#14181F]' : 'bg-[#CBD5E1]'
                      }`}
                      style={{ height: `${heightPct * 0.72}%` }}
                    />
                  </div>
                  <span
                    className={`mt-2 text-[11px] font-mono-tabular px-2 py-0.5 rounded-full ${
                      isSelected ? 'bg-[#14181F] text-white font-semibold' : 'text-[#8492A6]'
                    }`}
                  >
                    {pt.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Most Requested Lab Tests Barcode Utilization Chart (mirrors Chair Utilization card) */}
        <div className="lg:col-span-5 surface-card p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2">
              <LineChart className="w-4 h-4 text-[#526071]" />
              <div>
                <h2 className="text-sm font-bold text-[#14181F]">
                  Most Requested Lab Tests
                </h2>
                <p className="text-[11px] text-[#64748B]">
                  Order share across catalog · {db.orders.length} total orders
                </p>
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-12 gap-4 items-end">
            <div className="col-span-4">
              <p className="text-4xl font-light text-[#14181F] font-mono-tabular">
                {labCompletionRate}%
              </p>
              <p className="text-[11px] text-[#64748B] mt-1 leading-snug">
                completed test turnaround rate
              </p>
            </div>

            {/* Vertical Barcode Tick Columns */}
            <div className="col-span-8 grid grid-cols-4 gap-3">
              {labTestsStats.map((test, idx) => {
                const tickCount = Math.max(4, Math.round((test.sharePct / 50) * 14));
                const isCoral = idx >= 2;
                return (
                  <div key={test.id} className="border-l border-[#E2E8F0] pl-2.5">
                    <p className="text-[11px] text-[#64748B] truncate">{test.shortName}</p>
                    <p className="text-lg font-light text-[#14181F] font-mono-tabular leading-tight">
                      {test.count}
                    </p>
                    <p className="text-[10px] text-[#8492A6] mb-2 font-mono-tabular">
                      {test.sharePct}% share
                    </p>
                    {/* Dense vertical tick bars */}
                    <div className="flex items-end gap-[2px] h-11">
                      {Array.from({ length: 14 }).map((_, i) => {
                        const active = i < tickCount;
                        return (
                          <span
                            key={i}
                            className={`w-[2px] rounded-full ${
                              !active
                                ? 'h-4 bg-[#E2E8F0]'
                                : isCoral
                                ? 'h-10 bg-[#D96B43]'
                                : 'h-10 bg-[#14181F]'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* 3. Doctor Performance & Clinical KPIs Radar Chart (mirrors Clinical KPIs card) */}
        <div className="lg:col-span-3 surface-card p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Stethoscope className="w-4 h-4 text-[#526071]" />
              <div>
                <h2 className="text-sm font-bold text-[#14181F]">Doctor Performance</h2>
                <p className="text-[11px] text-[#64748B]">Clinical KPIs vs target</p>
              </div>
            </div>
          </div>

          <div className="flex justify-center my-2">
            <svg width={radarSize} height={radarSize} viewBox={`0 0 ${radarSize} ${radarSize}`}>
              {/* Concentric Pentagons */}
              {[0.4, 0.7, 1].map((scale) => {
                const pts = radarAxes
                  .map((_, i) => {
                    const angle = (Math.PI * 2 * i) / radarAxes.length - Math.PI / 2;
                    const x = radarCenter + Math.cos(angle) * radarRadius * scale;
                    const y = radarCenter + Math.sin(angle) * radarRadius * scale;
                    return `${x.toFixed(1)},${y.toFixed(1)}`;
                  })
                  .join(' ');
                return (
                  <polygon
                    key={scale}
                    points={pts}
                    fill="none"
                    stroke="#DCE4EE"
                    strokeWidth="1"
                  />
                );
              })}

              {/* Target dashed polygon */}
              <polygon
                points={radarPoints.map((p) => `${p.tx.toFixed(1)},${p.ty.toFixed(1)}`).join(' ')}
                fill="none"
                stroke="#14181F"
                strokeWidth="1"
                strokeDasharray="3 3"
              />

              {/* Actual performance polygon */}
              <polygon
                points={radarPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
                fill="rgba(123, 147, 240, 0.34)"
                stroke="#5B76E8"
                strokeWidth="1.8"
              />

              {radarPoints.map((p) => (
                <g key={p.label}>
                  <circle cx={p.x} cy={p.y} r="2.5" fill="#14181F" />
                  <text
                    x={p.lx}
                    y={p.ly}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className="fill-[#526071] text-[9px] font-medium"
                  >
                    {p.label}
                  </text>
                </g>
              ))}
            </svg>
          </div>

          <div className="space-y-1.5 border-t border-[#EEF2F7] pt-3">
            {doctorMetrics.map((doc) => (
              <div key={doc.id} className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#14181F] truncate">{doc.name}</span>
                <span className="font-mono-tabular text-[#526071] shrink-0">
                  {doc.visits} visits · {doc.tests} tests
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom Row: Revenue Trends & Patient Growth Statistics (mirrors Financial Snapshot) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Revenue Trends */}
        <div className="lg:col-span-6 surface-card p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-[#14181F]">Revenue Trends</h2>
              <p className="text-[11px] text-[#64748B]">
                Estimated diagnostic billing over last 6 months
              </p>
              <p className="text-3xl font-light text-[#14181F] font-mono-tabular mt-2">
                PKR {totalRevenue.toLocaleString()}
              </p>
            </div>
            {role === 'Administrator' && (
              <button
                type="button"
                onClick={() => onNavigateSection('reports')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#14181F] hover:bg-[#262D38] text-white text-xs font-semibold cursor-pointer"
              >
                <span>Open Reports</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="mt-6 h-28 flex items-end gap-3 border-b border-[#E5ECF4] pb-2">
            {revenueTrends.map((rev) => {
              const hPct = rev.total === 0 ? 6 : Math.max(12, Math.round((rev.total / maxRevenue) * 100));
              return (
                <div key={rev.ym} className="flex-1 flex flex-col items-center justify-end h-full gap-1">
                  <span className="text-[10px] font-mono-tabular text-[#64748B]">
                    {rev.total > 0 ? rev.total.toLocaleString() : '0'}
                  </span>
                  <div className="w-full max-w-[34px] flex-1 flex items-end">
                    <div
                      className={`w-full rounded-t-md ${
                        rev.total > 0 ? 'bg-[#7B93F0]' : 'bg-[#E2E8F0]'
                      }`}
                      style={{ height: `${hPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex items-center gap-3 pt-2">
            {revenueTrends.map((rev) => (
              <div key={rev.ym} className="flex-1 text-center text-[11px] text-[#8492A6]">
                {rev.label}
              </div>
            ))}
          </div>
        </div>

        {/* Patient Growth Statistics */}
        <div className="lg:col-span-6 surface-card p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-[#14181F]">
                Patient Growth Statistics
              </h2>
              <p className="text-[11px] text-[#64748B]">
                Cumulative patient registrations across last 6 months
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#D96B43]/12 text-[#C4552D] text-xs font-semibold font-mono-tabular">
              {totalPatients} Total
            </span>
          </div>

          <div className="mt-2">
            <svg viewBox={`0 0 ${gw} ${gh}`} className="w-full h-32">
              <defs>
                <linearGradient id="patientGrowthGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#7B93F0" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#7B93F0" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              {growthArea && <path d={growthArea} fill="url(#patientGrowthGrad)" />}
              {growthPath && (
                <path
                  d={growthPath}
                  fill="none"
                  stroke="#14181F"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {growthCoords.map((pt) => (
                <g key={pt.ym}>
                  <circle cx={pt.x} cy={pt.y} r="3.5" fill="#ffffff" stroke="#14181F" strokeWidth="2" />
                  <text
                    x={pt.x}
                    y={pt.y - 8}
                    textAnchor="middle"
                    className="fill-[#14181F] text-[10px] font-semibold"
                  >
                    {pt.cumulative}
                  </text>
                </g>
              ))}
            </svg>
          </div>

          <div className="flex items-center justify-between px-3 pt-1 border-t border-[#EEF2F7]">
            {patientGrowth.map((pt) => (
              <div key={pt.ym} className="text-center">
                <span className="block text-[11px] text-[#8492A6]">{pt.label}</span>
                <span className="block text-[10px] font-mono-tabular text-[#4E69D6] font-semibold">
                  +{pt.added}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Doctors' Weekly Timings for Administrator */}
      {role === 'Administrator' && (
        <section className="surface-card p-6">
          <h2 className="text-sm font-bold text-[#14181F] mb-4">
            Doctors&apos; Weekly Timings
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5ECF4] text-[11px] uppercase text-[#64748B]">
                  <th className="py-2.5 px-3">Doctor</th>
                  <th className="py-2.5 px-3">Specialization</th>
                  <th className="py-2.5 px-3">Day</th>
                  <th className="py-2.5 px-3">From</th>
                  <th className="py-2.5 px-3">To</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {db.availability.map((av) => {
                  const doc = db.physicians.find((p) => p.physician_id === av.physician_id);
                  return (
                    <tr key={av.availability_id} className="hover:bg-[#F8FAFC]">
                      <td className="py-2.5 px-3 font-medium text-[#14181F]">{doc?.full_name}</td>
                      <td className="py-2.5 px-3 text-[#526071]">{doc?.specialization}</td>
                      <td className="py-2.5 px-3 text-[#526071]">{WEEKDAYS[av.day_of_week]}</td>
                      <td className="py-2.5 px-3 font-mono-tabular text-[#14181F]">{av.start_time}</td>
                      <td className="py-2.5 px-3 font-mono-tabular text-[#14181F]">{av.end_time}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
