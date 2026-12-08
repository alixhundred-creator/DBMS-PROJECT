import React, { useMemo, useState } from 'react';
import { ArrowRight, CalendarDays, Eye, LineChart, Search, Stethoscope, TrendingUp, X } from 'lucide-react';
import { AppointmentStatus, DashboardSection, MediTraceDatabase, StaffRole } from '../types/meditrace';
import { REGISTRATION_FEE, getPhysicianFee } from '../data/meditraceStore';
import { updateAppointmentApi } from '../lib/api';
import { StatusLabel } from './StatusText';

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
  return Math.max(0, Math.min(78, ((mins - start) / (end - start)) * 100));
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
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Scheduled' | 'Checked-In' | 'Completed'>('ALL');
  const [apptMode, setApptMode] = useState<'daily' | 'monthly'>('daily');
  const [selectedStemIdx, setSelectedStemIdx] = useState<number>(5);
  const [detailModal, setDetailModal] = useState<
    'patients' | 'appointments' | 'samples' | 'results' | 'tests' | 'doctors' | null
  >(null);
  const [modalSearch, setModalSearch] = useState('');
  const [apptScope, setApptScope] = useState<'today' | 'all'>('today');
  const [sampleScope, setSampleScope] = useState<'active' | 'all'>('active');

  const openDetailModal = (
    modal: 'patients' | 'appointments' | 'samples' | 'results' | 'tests' | 'doctors'
  ) => {
    setModalSearch('');
    setApptScope('today');
    setSampleScope('active');
    setDetailModal(modal);
  };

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
  const scheduleBaseAppointments = useMemo(() => {
    const base = db.appointments.filter((a) => {
      if (a.status === 'Cancelled' || a.status === 'No-Show') return false;
      if (timeframe === 'Today') {
        return a.appointment_date === today || a.status === 'Checked-In' || a.status === 'Scheduled';
      }
      if (timeframe === 'Week') {
        const diffDays = Math.abs(
          (new Date(`${a.appointment_date}T00:00:00`).getTime() -
            new Date(`${today}T00:00:00`).getTime()) /
            86400000
        );
        return diffDays <= 7;
      }
      return monthKey(a.appointment_date) === monthKey(today);
    });
    return scheduleFilter === 'ALL'
      ? base
      : base.filter((a) => a.booking_source === scheduleFilter);
  }, [db.appointments, timeframe, today, scheduleFilter]);

  const statusCounts = useMemo(
    () => ({
      all: scheduleBaseAppointments.length,
      scheduled: scheduleBaseAppointments.filter((a) => a.status === 'Scheduled').length,
      inClinic: scheduleBaseAppointments.filter((a) => a.status === 'Checked-In').length,
      completed: scheduleBaseAppointments.filter((a) => a.status === 'Completed').length,
    }),
    [scheduleBaseAppointments]
  );

  const scheduleAppointments = useMemo(() => {
    if (statusFilter === 'ALL') return scheduleBaseAppointments;
    return scheduleBaseAppointments.filter((a) => a.status === statusFilter);
  }, [scheduleBaseAppointments, statusFilter]);

  const nextUpAppt = useMemo(() => {
    const pool = statusFilter === 'ALL' ? db.appointments : scheduleAppointments;
    return (
      pool.find((a) => a.status === 'Checked-In') ||
      pool.find((a) => a.status === 'Scheduled') ||
      pool[0]
    );
  }, [db.appointments, scheduleAppointments, statusFilter]);

  const nextUpPatient = nextUpAppt
    ? db.patients.find((p) => p.patient_id === nextUpAppt.patient_id)
    : undefined;
  const nextUpDoctor = nextUpAppt
    ? db.physicians.find((d) => d.physician_id === nextUpAppt.physician_id)
    : undefined;

  const handleQuickSeatOrComplete = async () => {
    if (!nextUpAppt) return;
    const nextStatus: AppointmentStatus =
      nextUpAppt.status === 'Scheduled' ? 'Checked-In' : 'Completed';
    try {
      const res = await updateAppointmentApi(nextUpAppt.appointment_id, {
        status: nextStatus,
      });
      onUpdateDb(res.db);
    } catch {
      // ignore transient error
    }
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

  // 2. Most Requested Lab Tests (Full Catalog + Top 4 for Card)
  const allLabTestsStats = useMemo(() => {
    const activeOrders = db.orders.filter((o) => o.status !== 'Cancelled');
    const totalOrders = Math.max(1, activeOrders.length);
    return db.testTypes
      .map((t) => {
        const matching = activeOrders.filter((o) => o.test_type_id === t.test_type_id);
        const count = matching.length;
        const completedCount = matching.filter((o) => o.status === 'Completed').length;
        const sharePct = Math.round((count / totalOrders) * 100);
        return {
          id: t.test_type_id,
          fullName: t.test_name,
          sampleType: t.sample_type,
          unit: t.unit ?? '—',
          referenceRange: t.reference_range ?? '—',
          turnaroundHrs: t.turnaround_hrs,
          price: t.price,
          count,
          completedCount,
          pendingCount: count - completedCount,
          revenue: count * t.price,
          sharePct,
        };
      })
      .sort((a, b) => b.count - a.count || b.revenue - a.revenue);
  }, [db.testTypes, db.orders]);

  const labTestsStats = useMemo(() => allLabTestsStats.slice(0, 4), [allLabTestsStats]);

  const labCompletionRate = useMemo(() => {
    if (db.orders.length === 0) return 0;
    const completed = db.orders.filter((o) => o.status === 'Completed').length;
    return Math.round((completed / db.orders.length) * 100);
  }, [db.orders]);

  // 3. Doctor Performance & Clinical KPIs Radar Chart
  const doctorMetrics = useMemo(() => {
    return db.physicians.map((doc) => {
      const fee = getPhysicianFee(doc);
      const docAppts = db.appointments.filter(
        (a) => a.physician_id === doc.physician_id && a.status !== 'Cancelled' && a.status !== 'No-Show'
      );
      const visits = docAppts.length;
      const completed = docAppts.filter((a) => a.status === 'Completed').length;
      const scheduled = docAppts.filter((a) => a.status === 'Scheduled').length;
      const checkedIn = docAppts.filter((a) => a.status === 'Checked-In').length;
      const tests = db.orders.filter((o) => o.physician_id === doc.physician_id).length;
      const completionRate = visits > 0 ? Math.round((completed / visits) * 100) : 0;
      const consultationRevenue = visits * fee;
      const scheduleDays = db.availability
        .filter((av) => av.physician_id === doc.physician_id)
        .map((av) => `${WEEKDAYS[av.day_of_week]?.slice(0, 3)} ${av.start_time}-${av.end_time}`);
      return {
        id: doc.physician_id,
        name: doc.full_name,
        specialization: doc.specialization,
        phone: doc.phone ?? '—',
        fee,
        visits,
        completed,
        scheduled,
        checkedIn,
        tests,
        completionRate,
        consultationRevenue,
        scheduleDays,
      };
    });
  }, [db.physicians, db.appointments, db.orders, db.availability]);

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
    const physicianMap = new Map(db.physicians.map((p) => [p.physician_id, p]));
    return getLastNMonths(6).map((ym) => {
      const doctorFees = db.appointments
        .filter(
          (a) =>
            monthKey(a.appointment_date) === ym &&
            a.status !== 'Cancelled' &&
            a.status !== 'No-Show'
        )
        .reduce((sum, a) => sum + getPhysicianFee(physicianMap.get(a.physician_id)), 0);

      const labRevenue = db.orders
        .filter((o) => monthKey(o.ordered_at) === ym && o.status !== 'Cancelled')
        .reduce((sum, o) => sum + (priceMap.get(o.test_type_id) ?? 0), 0);

      const registrationFees =
        db.patients.filter((p) => monthKey(p.registered_at) === ym).length * REGISTRATION_FEE;

      return {
        ym,
        label: formatMonthLabel(ym),
        doctorFees,
        labRevenue,
        registrationFees,
        total: doctorFees + labRevenue + registrationFees,
      };
    });
  }, [db.appointments, db.physicians, db.orders, db.testTypes, db.patients]);

  const totalDoctorFees = revenueTrends.reduce((s, r) => s + r.doctorFees, 0);
  const totalLabRevenue = revenueTrends.reduce((s, r) => s + r.labRevenue, 0);
  const totalRegistrationFees = revenueTrends.reduce((s, r) => s + r.registrationFees, 0);
  const totalRevenue = totalDoctorFees + totalLabRevenue + totalRegistrationFees;
  const maxRevenue = Math.max(1000, ...revenueTrends.map((r) => r.total));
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
          <div className="flex items-center gap-1 p-1 bg-white border border-[#000000] rounded-full">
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

      {/* 4 Core KPI Strip (Clickable with Detail Views) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {(
          [
            {
              key: 'patients',
              label: 'Total Patients',
              value: totalPatients,
              note: 'Registered profiles',
            },
            {
              key: 'appointments',
              label: 'Appointments Today',
              value: appointmentsToday,
              note: today,
            },
            {
              key: 'samples',
              label: 'Samples in Lab',
              value: samplesInLab,
              note: 'Pending / processing',
            },
            {
              key: 'results',
              label: 'Results Reported',
              value: resultsReported,
              note: 'Verified lab reports',
            },
          ] as const
        ).map((kpi) => (
          <button
            key={kpi.key}
            type="button"
            onClick={() => openDetailModal(kpi.key)}
            className="surface-card px-5 py-4 flex items-center justify-between gap-3 text-left w-full cursor-pointer transition-all hover:border-[#14181F] hover:shadow-sm group focus:outline-none focus:ring-2 focus:ring-[#4E69D6]/35"
          >
            <div>
              <p className="text-xs font-medium text-[#64748B] group-hover:text-[#14181F] transition-colors">
                {kpi.label}
              </p>
              <p className="text-2xl sm:text-3xl font-light text-[#14181F] font-mono-tabular mt-1">
                {kpi.value}
              </p>
            </div>
            <div className="flex flex-col items-end gap-1.5 shrink-0">
              <span className="text-[11px] font-mono-tabular text-[#8492A6] text-right">
                {kpi.note}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#4E69D6] group-hover:text-[#14181F] transition-colors">
                <Eye className="w-3 h-3" />
                <span>View details</span>
              </span>
            </div>
          </button>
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

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {(
              [
                { key: 'ALL', label: 'All', count: statusCounts.all },
                { key: 'Scheduled', label: 'Scheduled', count: statusCounts.scheduled },
                { key: 'Checked-In', label: 'In clinic', count: statusCounts.inClinic },
                { key: 'Completed', label: 'Completed', count: statusCounts.completed },
              ] as const
            ).map((pill) => {
              const active = statusFilter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setStatusFilter(pill.key)}
                  aria-pressed={active}
                  className={`px-3 py-1.5 rounded-full font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#14181F] text-white font-semibold shadow-xs'
                      : 'bg-[#F8FAFC] text-[#526071] border border-[#E2E8F0] hover:border-[#14181F] hover:text-[#14181F]'
                  }`}
                >
                  {pill.label}{' '}
                  <span className={`font-mono-tabular ${active ? 'text-white/85' : 'text-[#8492A6]'}`}>
                    {pill.count}
                  </span>
                </button>
              );
            })}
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

          {/* Right Physician Hourly Schedule Timeline (Collision-Free Multi-Lane Layout) */}
          <div className="lg:col-span-8 overflow-x-auto">
            <div className="min-w-[780px] relative">
              {/* Time header */}
              <div className="grid grid-cols-10 pl-36 pb-2 border-b border-[#E5ECF4] text-[11px] font-mono-tabular text-[#8492A6]">
                {HOURS.map((h) => (
                  <div key={h} className="text-left">
                    {h}
                  </div>
                ))}
              </div>

              {/* Live coral vertical marker at ~11:30 */}
              <div
                className="absolute top-6 bottom-0 w-px bg-[#D96B43]/70 z-10 pointer-events-none"
                style={{ left: 'calc(9rem + 28%)' }}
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
                    .sort((a, b) => a.start_time.localeCompare(b.start_time));

                  // Assign collision-free horizontal lanes
                  const CARD_WIDTH_PCT = 22;
                  const GAP_PCT = 1.5;
                  const laneEnds: number[] = [];
                  const placedAppts = docAppts.map((appt) => {
                    const leftPct = Math.min(100 - CARD_WIDTH_PCT, Math.max(0, timeToPercent(appt.start_time)));
                    let lane = laneEnds.findIndex((endPct) => endPct <= leftPct - GAP_PCT);
                    if (lane === -1) {
                      lane = laneEnds.length;
                      laneEnds.push(leftPct + CARD_WIDTH_PCT);
                    } else {
                      laneEnds[lane] = leftPct + CARD_WIDTH_PCT;
                    }
                    return { appt, leftPct, lane };
                  });
                  const laneCount = Math.max(1, laneEnds.length);
                  const rowHeightPx = laneCount * 58;

                  return (
                    <div key={doc.physician_id} className="flex items-start py-3.5">
                      <div className="w-36 pr-3 pt-2 shrink-0">
                        <p className="text-xs font-bold text-[#14181F] truncate">
                          {doc.full_name}
                        </p>
                        <p className="text-[11px] text-[#8492A6] truncate">
                          {doc.specialization}
                        </p>
                      </div>
                      <div className="flex-1 relative" style={{ height: `${rowHeightPx}px` }}>
                        {placedAppts.length === 0 ? (
                          <div className="h-full flex items-center">
                            <span className="text-[11px] text-[#94A3B8] border border-dashed border-[#DCE4EE] rounded-xl px-3 py-1.5">
                              No matching slots for current filter
                            </span>
                          </div>
                        ) : (
                          placedAppts.map(({ appt, leftPct, lane }) => {
                            const pat = db.patients.find((p) => p.patient_id === appt.patient_id);
                            const isDark = appt.status === 'Checked-In';
                            const isPeriwinkle = appt.status === 'Scheduled';
                            return (
                              <div
                                key={appt.appointment_id}
                                title={`${pat ? `${pat.first_name} ${pat.last_name}` : 'Patient'} · ${appt.appointment_date} ${appt.start_time} · ${appt.status}`}
                                style={{
                                  left: `${leftPct}%`,
                                  width: `${CARD_WIDTH_PCT}%`,
                                  top: `${lane * 58 + 4}px`,
                                  height: '50px',
                                }}
                                className={`absolute rounded-xl px-3 py-1.5 flex flex-col justify-center border transition-shadow hover:shadow-md hover:z-20 ${
                                  isDark
                                    ? 'bg-[#14181F] text-white border-[#14181F]'
                                    : isPeriwinkle
                                    ? 'bg-[#8FA6F6]/25 text-[#14181F] border-[#8FA6F6]/60'
                                    : 'bg-white text-[#14181F] border-[#DCE4EE]'
                                }`}
                              >
                                <p className="text-xs font-semibold truncate">
                                  {pat ? `${pat.first_name} ${pat.last_name}` : 'Patient'}
                                </p>
                                <p
                                  className={`text-[10px] truncate font-mono-tabular ${
                                    isDark ? 'text-white/75' : 'text-[#64748B]'
                                  }`}
                                >
                                  {appt.start_time} · {appt.status === 'Checked-In' ? 'In clinic' : appt.status}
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

        {/* 2. Most Requested Lab Tests (Readable 2x2 Cards + Barcode Utilization + Detail View) */}
        <div className="lg:col-span-5 surface-card p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <LineChart className="w-4 h-4 text-[#526071]" />
                <div>
                  <h2 className="text-sm font-bold text-[#14181F]">
                    Most Requested Lab Tests
                  </h2>
                  <p className="text-[11px] text-[#64748B]">
                    {labCompletionRate}% turnaround · {db.orders.length} total orders
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailModal('tests')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F8FAFC] hover:bg-[#14181F] text-[#14181F] hover:text-white border border-[#DCE4EE] hover:border-[#14181F] text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>View Details</span>
              </button>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {labTestsStats.map((test, idx) => {
              const tickCount = Math.max(4, Math.round((test.sharePct / 50) * 14));
              const isCoral = idx >= 2;
              return (
                <button
                  key={test.id}
                  type="button"
                  onClick={() => setDetailModal('tests')}
                  className="text-left p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4] hover:border-[#14181F] transition-colors cursor-pointer flex flex-col justify-between gap-2.5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-[#14181F] leading-snug">
                        {test.fullName}
                      </p>
                      <span className="text-sm font-semibold text-[#14181F] font-mono-tabular shrink-0">
                        {test.count}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#64748B] font-mono-tabular mt-0.5">
                      {test.sharePct}% share · PKR {test.price.toLocaleString()}
                    </p>
                  </div>

                  <div className="flex items-end gap-[3px] h-7">
                    {Array.from({ length: 16 }).map((_, i) => {
                      const active = i < tickCount;
                      return (
                        <span
                          key={i}
                          className={`w-[2.5px] rounded-full ${
                            !active
                              ? 'h-3 bg-[#E2E8F0]'
                              : isCoral
                              ? 'h-7 bg-[#D96B43]'
                              : 'h-7 bg-[#14181F]'
                          }`}
                        />
                      );
                    })}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Doctor Performance & Clinical KPIs Radar Chart + Detail View */}
        <div className="lg:col-span-3 surface-card p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Stethoscope className="w-4 h-4 text-[#526071]" />
                <div>
                  <h2 className="text-sm font-bold text-[#14181F]">Doctor Performance</h2>
                  <p className="text-[11px] text-[#64748B]">Clinical KPIs vs target</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailModal('doctors')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F8FAFC] hover:bg-[#14181F] text-[#14181F] hover:text-white border border-[#DCE4EE] hover:border-[#14181F] text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Eye className="w-3 h-3" />
                <span>Details</span>
              </button>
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

          <div className="space-y-2 border-t border-[#EEF2F7] pt-3">
            {doctorMetrics.map((doc) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => setDetailModal('doctors')}
                className="w-full text-left flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl hover:bg-[#F8FAFC] transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#14181F] truncate">{doc.name}</p>
                  <p className="text-[10px] text-[#64748B] truncate">{doc.specialization}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs font-mono-tabular font-semibold text-[#14181F]">
                    {doc.visits} visits
                  </p>
                  <p className="text-[10px] font-mono-tabular text-[#526071]">
                    {doc.completionRate}% done · {doc.tests} tests
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom Row: Revenue Trends (All Clinic Streams) & Patient Growth Statistics */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Revenue Trends */}
        <div className="lg:col-span-6 surface-card p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-[#14181F]">Revenue Trends</h2>
              <p className="text-[11px] text-[#64748B]">
                Doctor consultation fees, lab diagnostics &amp; registration fees (6m)
              </p>
              <p className="text-3xl font-light text-[#14181F] font-mono-tabular mt-2">
                PKR {totalRevenue.toLocaleString()}
              </p>
            </div>
            {role === 'Administrator' && (
              <button
                type="button"
                onClick={() => onNavigateSection('reports')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#14181F] hover:bg-[#262D38] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <span>Open Reports</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-[#526071]">
            <span className="inline-flex items-center gap-1.5 font-mono-tabular">
              <span className="w-2.5 h-2.5 rounded-full bg-[#14181F]" />
              Doctor Fees: <strong className="text-[#14181F]">PKR {totalDoctorFees.toLocaleString()}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono-tabular">
              <span className="w-2.5 h-2.5 rounded-full bg-[#7B93F0]" />
              Lab Tests: <strong className="text-[#14181F]">PKR {totalLabRevenue.toLocaleString()}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono-tabular">
              <span className="w-2.5 h-2.5 rounded-full bg-[#D96B43]" />
              Registration: <strong className="text-[#14181F]">PKR {totalRegistrationFees.toLocaleString()}</strong>
            </span>
          </div>

          <div className="mt-5 h-28 flex items-end gap-3 border-b border-[#E5ECF4] pb-2">
            {revenueTrends.map((rev) => {
              const totalPct = rev.total === 0 ? 6 : Math.max(14, Math.round((rev.total / maxRevenue) * 100));
              const docPct = rev.total > 0 ? Math.round((rev.doctorFees / rev.total) * 100) : 0;
              const labPct = rev.total > 0 ? Math.round((rev.labRevenue / rev.total) * 100) : 0;
              const regPct = rev.total > 0 ? Math.max(0, 100 - docPct - labPct) : 0;
              return (
                <div
                  key={rev.ym}
                  title={`${rev.label}: Doctors PKR ${rev.doctorFees.toLocaleString()} · Lab PKR ${rev.labRevenue.toLocaleString()} · Reg PKR ${rev.registrationFees.toLocaleString()}`}
                  className="flex-1 flex flex-col items-center justify-end h-full gap-1"
                >
                  <span className="text-[10px] font-mono-tabular text-[#64748B]">
                    {rev.total > 0 ? rev.total.toLocaleString() : '0'}
                  </span>
                  <div className="w-full max-w-[36px] flex-1 flex items-end">
                    {rev.total > 0 ? (
                      <div
                        className="w-full rounded-t-md overflow-hidden flex flex-col-reverse"
                        style={{ height: `${totalPct}%` }}
                      >
                        {docPct > 0 && (
                          <div className="w-full bg-[#14181F]" style={{ height: `${docPct}%` }} />
                        )}
                        {labPct > 0 && (
                          <div className="w-full bg-[#7B93F0]" style={{ height: `${labPct}%` }} />
                        )}
                        {regPct > 0 && (
                          <div className="w-full bg-[#D96B43]" style={{ height: `${regPct}%` }} />
                        )}
                      </div>
                    ) : (
                      <div className="w-full rounded-t-md bg-[#E2E8F0]" style={{ height: '6%' }} />
                    )}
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

      {/* Detail Modal: KPI Cards, Most Requested Lab Tests, OR Doctor Performance */}
      {detailModal && (
        <div
          className="fixed inset-0 z-50 bg-[#14181F]/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setDetailModal(null)}
        >
          <div
            className="w-full max-w-5xl max-h-[88vh] overflow-y-auto bg-white rounded-[24px] shadow-2xl border border-[#DCE4EE] p-6 sm:p-7 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E5ECF4] pb-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5B76E8]">
                  {detailModal === 'tests' || detailModal === 'doctors'
                    ? 'Detailed Analytics Breakdown'
                    : 'Clinic KPI Breakdown'}
                </p>
                <h3 className="text-xl font-bold text-[#14181F] mt-0.5">
                  {detailModal === 'patients'
                    ? 'Total Patients — Registered Profiles'
                    : detailModal === 'appointments'
                    ? 'Appointments — Schedule & Visit Details'
                    : detailModal === 'samples'
                    ? 'Samples in Lab — Specimen Tracking'
                    : detailModal === 'results'
                    ? 'Results Reported — Verified Lab Reports'
                    : detailModal === 'tests'
                    ? 'Most Requested Lab Tests — Full Catalog Details'
                    : 'Doctor Performance — Detailed Clinical Metrics'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailModal(null)}
                className="p-2 rounded-full bg-[#F8FAFC] border border-[#DCE4EE] text-[#526071] hover:text-[#14181F] hover:border-[#14181F] cursor-pointer"
                aria-label="Close details modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {detailModal === 'patients' && (() => {
              const q = modalSearch.trim().toLowerCase();
              const filtered = db.patients.filter((p) => {
                if (!q) return true;
                return (
                  String(p.patient_id) === q ||
                  `${p.first_name} ${p.last_name}`.toLowerCase().includes(q) ||
                  p.phone.toLowerCase().includes(q) ||
                  (p.email ?? '').toLowerCase().includes(q)
                );
              });
              const registeredThisMonth = db.patients.filter(
                (p) => monthKey(p.registered_at) === monthKey(today)
              ).length;
              const portalLinked = db.patients.filter((p) => p.user_id !== null || Boolean(p.email)).length;

              return (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                      <span className="text-[11px] uppercase font-semibold text-[#64748B]">Total Registered</span>
                      <p className="text-2xl font-light text-[#14181F] font-mono-tabular mt-1">
                        {db.patients.length}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                      <span className="text-[11px] uppercase font-semibold text-[#64748B]">New This Month</span>
                      <p className="text-2xl font-light text-[#14181F] font-mono-tabular mt-1">
                        {registeredThisMonth}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                      <span className="text-[11px] uppercase font-semibold text-[#64748B]">Portal Accounts</span>
                      <p className="text-2xl font-light text-[#14181F] font-mono-tabular mt-1">
                        {portalLinked}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                      <span className="text-[11px] uppercase font-semibold text-[#64748B]">Total Visits Logged</span>
                      <p className="text-2xl font-light text-[#14181F] font-mono-tabular mt-1">
                        {db.appointments.length}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="relative flex-1 min-w-[220px] max-w-sm">
                      <Search className="w-3.5 h-3.5 text-[#8492A6] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        value={modalSearch}
                        onChange={(e) => setModalSearch(e.target.value)}
                        placeholder="Search by ID, name, phone, or email..."
                        className="w-full pl-8 pr-3 py-2 text-xs border border-[#D4DDE8] rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F]"
                      />
                    </div>
                    {role !== 'LabTechnician' && (
                      <button
                        type="button"
                        onClick={() => {
                          setDetailModal(null);
                          onNavigateSection('patients');
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#14181F] hover:bg-[#262D38] text-white text-xs font-semibold cursor-pointer"
                      >
                        <span>Open Patients Module</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#E5ECF4] text-[11px] uppercase text-[#64748B]">
                          <th className="py-2.5 px-3">ID</th>
                          <th className="py-2.5 px-3">Patient Name</th>
                          <th className="py-2.5 px-3">Gender / DOB</th>
                          <th className="py-2.5 px-3">Phone</th>
                          <th className="py-2.5 px-3">Email</th>
                          <th className="py-2.5 px-3">Registered</th>
                          <th className="py-2.5 px-3 text-right">Visits</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {filtered.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-6 text-center text-[#64748B]">
                              No patients match your search.
                            </td>
                          </tr>
                        ) : (
                          filtered.map((p) => {
                            const visits = db.appointments.filter((a) => a.patient_id === p.patient_id).length;
                            return (
                              <tr key={p.patient_id} className="hover:bg-[#F8FAFC]">
                                <td className="py-2.5 px-3 font-mono-tabular font-semibold text-[#526071]">
                                  #{p.patient_id}
                                </td>
                                <td className="py-2.5 px-3 font-semibold text-[#14181F] whitespace-nowrap">
                                  {p.first_name} {p.last_name}
                                </td>
                                <td className="py-2.5 px-3 text-xs text-[#526071] whitespace-nowrap">
                                  {p.gender} · <span className="font-mono-tabular">{p.date_of_birth}</span>
                                </td>
                                <td className="py-2.5 px-3 font-mono-tabular text-[#526071] whitespace-nowrap">
                                  {p.phone}
                                </td>
                                <td className="py-2.5 px-3 text-xs text-[#526071] max-w-[180px] truncate">
                                  {p.email ?? '—'}
                                </td>
                                <td className="py-2.5 px-3 font-mono-tabular text-xs text-[#64748B] whitespace-nowrap">
                                  {p.registered_at}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono-tabular font-semibold text-[#14181F]">
                                  {visits}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}

            {detailModal === 'appointments' && (() => {
              const scoped = (
                apptScope === 'today'
                  ? db.appointments.filter((a) => a.appointment_date === today)
                  : db.appointments
              )
                .slice()
                .sort((a, b) =>
                  b.appointment_date !== a.appointment_date
                    ? b.appointment_date.localeCompare(a.appointment_date)
                    : a.start_time.localeCompare(b.start_time)
                );

              const q = modalSearch.trim().toLowerCase();
              const filtered = scoped.filter((a) => {
                if (!q) return true;
                const pat = db.patients.find((p) => p.patient_id === a.patient_id);
                const doc = db.physicians.find((d) => d.physician_id === a.physician_id);
                const haystack = `#${a.appointment_id} ${a.appointment_date} ${pat?.first_name ?? ''} ${pat?.last_name ?? ''} ${doc?.full_name ?? ''} ${a.status} ${a.booking_source} ${a.reason ?? ''} ${a.diagnosis ?? ''}`.toLowerCase();
                return haystack.includes(q);
              });

              const scheduledCnt = scoped.filter((a) => a.status === 'Scheduled').length;
              const checkedInCnt = scoped.filter((a) => a.status === 'Checked-In').length;
              const completedCnt = scoped.filter((a) => a.status === 'Completed').length;

              return (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                      <span className="text-[11px] uppercase font-semibold text-[#64748B]">
                        {apptScope === 'today' ? "Today's Total" : 'All Appointments'}
                      </span>
                      <p className="text-2xl font-light text-[#14181F] font-mono-tabular mt-1">
                        {scoped.length}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                      <span className="text-[11px] uppercase font-semibold text-[#64748B]">Scheduled</span>
                      <p className="text-2xl font-light text-[#14181F] font-mono-tabular mt-1">
                        {scheduledCnt}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                      <span className="text-[11px] uppercase font-semibold text-[#64748B]">Checked-In</span>
                      <p className="text-2xl font-light text-[#14181F] font-mono-tabular mt-1">
                        {checkedInCnt}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                      <span className="text-[11px] uppercase font-semibold text-[#64748B]">Completed</span>
                      <p className="text-2xl font-light text-[#14181F] font-mono-tabular mt-1">
                        {completedCnt}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-full">
                        <button
                          type="button"
                          onClick={() => setApptScope('today')}
                          className={`px-3 py-1 text-xs font-semibold rounded-full cursor-pointer ${
                            apptScope === 'today' ? 'bg-[#14181F] text-white' : 'text-[#526071]'
                          }`}
                        >
                          Today ({appointmentsToday})
                        </button>
                        <button
                          type="button"
                          onClick={() => setApptScope('all')}
                          className={`px-3 py-1 text-xs font-semibold rounded-full cursor-pointer ${
                            apptScope === 'all' ? 'bg-[#14181F] text-white' : 'text-[#526071]'
                          }`}
                        >
                          All ({db.appointments.length})
                        </button>
                      </div>
                      <div className="relative min-w-[210px]">
                        <Search className="w-3.5 h-3.5 text-[#8492A6] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          value={modalSearch}
                          onChange={(e) => setModalSearch(e.target.value)}
                          placeholder="Search patient, doctor, status..."
                          className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#D4DDE8] rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F]"
                        />
                      </div>
                    </div>

                    {role !== 'LabTechnician' && (
                      <button
                        type="button"
                        onClick={() => {
                          setDetailModal(null);
                          onNavigateSection('patients');
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#14181F] hover:bg-[#262D38] text-white text-xs font-semibold cursor-pointer"
                      >
                        <span>Manage Appointments</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#E5ECF4] text-[11px] uppercase text-[#64748B]">
                          <th className="py-2.5 px-3">ID</th>
                          <th className="py-2.5 px-3">Date &amp; Time</th>
                          <th className="py-2.5 px-3">Patient</th>
                          <th className="py-2.5 px-3">Physician</th>
                          <th className="py-2.5 px-3">Source</th>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-3">Reason / Diagnosis</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {filtered.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-6 text-center text-[#64748B]">
                              {apptScope === 'today' && appointmentsToday === 0
                                ? 'No appointments scheduled for today. Switch to "All" above to view all clinic visits.'
                                : 'No appointments match your filter.'}
                            </td>
                          </tr>
                        ) : (
                          filtered.map((a) => {
                            const pat = db.patients.find((p) => p.patient_id === a.patient_id);
                            const doc = db.physicians.find((d) => d.physician_id === a.physician_id);
                            return (
                              <tr key={a.appointment_id} className="hover:bg-[#F8FAFC]">
                                <td className="py-2.5 px-3 font-mono-tabular text-[#64748B]">
                                  #{a.appointment_id}
                                </td>
                                <td className="py-2.5 px-3 font-mono-tabular text-xs whitespace-nowrap">
                                  {a.appointment_date} · {a.start_time}
                                </td>
                                <td className="py-2.5 px-3 font-semibold text-[#14181F] whitespace-nowrap">
                                  {pat ? `${pat.first_name} ${pat.last_name}` : '—'}
                                </td>
                                <td className="py-2.5 px-3 text-[#526071] whitespace-nowrap">
                                  {doc?.full_name ?? '—'}
                                </td>
                                <td className="py-2.5 px-3 text-xs text-[#526071]">{a.booking_source}</td>
                                <td className="py-2.5 px-3">
                                  <StatusLabel value={a.status} />
                                </td>
                                <td className="py-2.5 px-3 text-xs text-[#526071] max-w-[220px] truncate">
                                  {a.diagnosis ?? a.reason ?? '—'}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}

            {detailModal === 'samples' && (() => {
              const isInLab = (s: { status: string }) =>
                s.status === 'Pending Collection' ||
                s.status === 'Collected' ||
                s.status === 'In Progress';

              const scoped = sampleScope === 'active' ? db.samples.filter(isInLab) : db.samples;
              const q = modalSearch.trim().toLowerCase();
              const filtered = scoped.filter((s) => {
                if (!q) return true;
                const ord = db.orders.find((o) => o.order_id === s.order_id);
                const appt = ord ? db.appointments.find((a) => a.appointment_id === ord.appointment_id) : undefined;
                const pat = appt ? db.patients.find((p) => p.patient_id === appt.patient_id) : undefined;
                const tt = ord ? db.testTypes.find((t) => t.test_type_id === ord.test_type_id) : undefined;
                const haystack = `${s.barcode} ${ord?.order_ref ?? ''} ${pat?.first_name ?? ''} ${pat?.last_name ?? ''} ${tt?.test_name ?? ''} ${tt?.sample_type ?? ''} ${s.status}`.toLowerCase();
                return haystack.includes(q);
              });

              const pendingCnt = db.samples.filter((s) => s.status === 'Pending Collection').length;
              const collectedCnt = db.samples.filter((s) => s.status === 'Collected').length;
              const inProgressCnt = db.samples.filter((s) => s.status === 'In Progress').length;

              return (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                      <span className="text-[11px] uppercase font-semibold text-[#64748B]">Active in Lab</span>
                      <p className="text-2xl font-light text-[#14181F] font-mono-tabular mt-1">
                        {samplesInLab}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                      <span className="text-[11px] uppercase font-semibold text-[#64748B]">Pending Collection</span>
                      <p className="text-2xl font-light text-[#14181F] font-mono-tabular mt-1">
                        {pendingCnt}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                      <span className="text-[11px] uppercase font-semibold text-[#64748B]">Collected</span>
                      <p className="text-2xl font-light text-[#14181F] font-mono-tabular mt-1">
                        {collectedCnt}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                      <span className="text-[11px] uppercase font-semibold text-[#64748B]">In Progress</span>
                      <p className="text-2xl font-light text-[#14181F] font-mono-tabular mt-1">
                        {inProgressCnt}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-full">
                        <button
                          type="button"
                          onClick={() => setSampleScope('active')}
                          className={`px-3 py-1 text-xs font-semibold rounded-full cursor-pointer ${
                            sampleScope === 'active' ? 'bg-[#14181F] text-white' : 'text-[#526071]'
                          }`}
                        >
                          Active in Lab ({samplesInLab})
                        </button>
                        <button
                          type="button"
                          onClick={() => setSampleScope('all')}
                          className={`px-3 py-1 text-xs font-semibold rounded-full cursor-pointer ${
                            sampleScope === 'all' ? 'bg-[#14181F] text-white' : 'text-[#526071]'
                          }`}
                        >
                          All ({db.samples.length})
                        </button>
                      </div>
                      <div className="relative min-w-[210px]">
                        <Search className="w-3.5 h-3.5 text-[#8492A6] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          value={modalSearch}
                          onChange={(e) => setModalSearch(e.target.value)}
                          placeholder="Search barcode, patient, test..."
                          className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#D4DDE8] rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F]"
                        />
                      </div>
                    </div>

                    {(role === 'Administrator' || role === 'LabTechnician' || role === 'Physician') && (
                      <button
                        type="button"
                        onClick={() => {
                          setDetailModal(null);
                          onNavigateSection('laboratory');
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#14181F] hover:bg-[#262D38] text-white text-xs font-semibold cursor-pointer"
                      >
                        <span>Open Laboratory</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#E5ECF4] text-[11px] uppercase text-[#64748B]">
                          <th className="py-2.5 px-3">Barcode</th>
                          <th className="py-2.5 px-3">Order Ref</th>
                          <th className="py-2.5 px-3">Patient</th>
                          <th className="py-2.5 px-3">Test &amp; Specimen</th>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-3">Collected At</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {filtered.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-6 text-center text-[#64748B]">
                              No samples match your filter.
                            </td>
                          </tr>
                        ) : (
                          filtered.map((s) => {
                            const ord = db.orders.find((o) => o.order_id === s.order_id);
                            const appt = ord
                              ? db.appointments.find((a) => a.appointment_id === ord.appointment_id)
                              : undefined;
                            const pat = appt
                              ? db.patients.find((p) => p.patient_id === appt.patient_id)
                              : undefined;
                            const tt = ord
                              ? db.testTypes.find((t) => t.test_type_id === ord.test_type_id)
                              : undefined;
                            return (
                              <tr key={s.sample_id} className="hover:bg-[#F8FAFC]">
                                <td className="py-2.5 px-3 font-mono-tabular font-semibold text-[#14181F]">
                                  {s.barcode}
                                </td>
                                <td className="py-2.5 px-3 font-mono-tabular text-[#526071]">
                                  {ord?.order_ref ?? '—'}
                                </td>
                                <td className="py-2.5 px-3 font-medium text-[#14181F] whitespace-nowrap">
                                  {pat ? `${pat.first_name} ${pat.last_name}` : '—'}
                                </td>
                                <td className="py-2.5 px-3 text-[#526071]">
                                  {tt ? `${tt.test_name} (${tt.sample_type})` : '—'}
                                </td>
                                <td className="py-2.5 px-3">
                                  <StatusLabel value={s.status} />
                                </td>
                                <td className="py-2.5 px-3 font-mono-tabular text-xs text-[#64748B]">
                                  {s.collected_at ?? 'Pending'}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}

            {detailModal === 'results' && (() => {
              const q = modalSearch.trim().toLowerCase();
              const filtered = db.results.filter((r) => {
                if (!q) return true;
                const ord = db.orders.find((o) => o.order_id === r.order_id);
                const appt = ord
                  ? db.appointments.find((a) => a.appointment_id === ord.appointment_id)
                  : undefined;
                const pat = appt
                  ? db.patients.find((p) => p.patient_id === appt.patient_id)
                  : undefined;
                const tt = ord
                  ? db.testTypes.find((t) => t.test_type_id === ord.test_type_id)
                  : undefined;
                const haystack = `${ord?.order_ref ?? ''} ${pat?.first_name ?? ''} ${pat?.last_name ?? ''} ${tt?.test_name ?? ''} ${r.result_value} ${r.flag} ${r.remarks ?? ''}`.toLowerCase();
                return haystack.includes(q);
              });
              const normalCnt = db.results.filter((r) => r.flag === 'Normal').length;
              const flaggedCnt = db.results.filter((r) => r.flag !== 'Normal').length;
              const pendingOrdersCnt = db.orders.filter(
                (o) => o.status !== 'Completed' && o.status !== 'Cancelled'
              ).length;

              return (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                      <span className="text-[11px] uppercase font-semibold text-[#64748B]">Total Reported</span>
                      <p className="text-2xl font-light text-[#14181F] font-mono-tabular mt-1">
                        {db.results.length}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                      <span className="text-[11px] uppercase font-semibold text-[#64748B]">Normal</span>
                      <p className="text-2xl font-light text-[#14181F] font-mono-tabular mt-1">
                        {normalCnt}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                      <span className="text-[11px] uppercase font-semibold text-[#64748B]">Flagged</span>
                      <p className="text-2xl font-light text-[#14181F] font-mono-tabular mt-1">
                        {flaggedCnt}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                      <span className="text-[11px] uppercase font-semibold text-[#64748B]">Awaiting Result</span>
                      <p className="text-2xl font-light text-[#14181F] font-mono-tabular mt-1">
                        {pendingOrdersCnt}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="relative flex-1 min-w-[220px] max-w-sm">
                      <Search className="w-3.5 h-3.5 text-[#8492A6] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        value={modalSearch}
                        onChange={(e) => setModalSearch(e.target.value)}
                        placeholder="Search order ref, patient, test, or flag..."
                        className="w-full pl-8 pr-3 py-2 text-xs border border-[#D4DDE8] rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F]"
                      />
                    </div>
                    {(role === 'Administrator' || role === 'LabTechnician' || role === 'Physician') && (
                      <button
                        type="button"
                        onClick={() => {
                          setDetailModal(null);
                          onNavigateSection('laboratory');
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#14181F] hover:bg-[#262D38] text-white text-xs font-semibold cursor-pointer"
                      >
                        <span>Open Laboratory</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#E5ECF4] text-[11px] uppercase text-[#64748B]">
                          <th className="py-2.5 px-3">Order Ref</th>
                          <th className="py-2.5 px-3">Patient</th>
                          <th className="py-2.5 px-3">Test</th>
                          <th className="py-2.5 px-3">Result</th>
                          <th className="py-2.5 px-3">Reference</th>
                          <th className="py-2.5 px-3">Flag</th>
                          <th className="py-2.5 px-3">Remarks</th>
                          <th className="py-2.5 px-3">Entered At</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {filtered.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="py-6 text-center text-[#64748B]">
                              No lab results match your search.
                            </td>
                          </tr>
                        ) : (
                          filtered.map((r) => {
                            const ord = db.orders.find((o) => o.order_id === r.order_id);
                            const appt = ord
                              ? db.appointments.find((a) => a.appointment_id === ord.appointment_id)
                              : undefined;
                            const pat = appt
                              ? db.patients.find((p) => p.patient_id === appt.patient_id)
                              : undefined;
                            const tt = ord
                              ? db.testTypes.find((t) => t.test_type_id === ord.test_type_id)
                              : undefined;
                            return (
                              <tr key={r.result_id} className="hover:bg-[#F8FAFC]">
                                <td className="py-2.5 px-3 font-mono-tabular font-semibold text-[#14181F]">
                                  {ord?.order_ref ?? '—'}
                                </td>
                                <td className="py-2.5 px-3 font-medium text-[#14181F] whitespace-nowrap">
                                  {pat ? `${pat.first_name} ${pat.last_name}` : '—'}
                                </td>
                                <td className="py-2.5 px-3 text-[#526071]">{tt?.test_name ?? '—'}</td>
                                <td className="py-2.5 px-3 font-mono-tabular whitespace-nowrap">
                                  {r.result_value} {tt?.unit ?? ''}
                                </td>
                                <td className="py-2.5 px-3 font-mono-tabular text-xs text-[#526071]">
                                  {tt?.reference_range ?? '—'}
                                </td>
                                <td className="py-2.5 px-3">
                                  <StatusLabel value={r.flag} />
                                </td>
                                <td className="py-2.5 px-3 text-xs text-[#526071]">{r.remarks ?? '—'}</td>
                                <td className="py-2.5 px-3 font-mono-tabular text-xs text-[#64748B] whitespace-nowrap">
                                  {r.entered_at}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}

            {detailModal === 'tests' && (
              <div className="space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                    <span className="text-[11px] uppercase font-semibold text-[#64748B]">Catalog Tests</span>
                    <p className="text-2xl font-light text-[#14181F] font-mono-tabular mt-1">
                      {allLabTestsStats.length}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                    <span className="text-[11px] uppercase font-semibold text-[#64748B]">Total Orders</span>
                    <p className="text-2xl font-light text-[#14181F] font-mono-tabular mt-1">
                      {db.orders.filter((o) => o.status !== 'Cancelled').length}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                    <span className="text-[11px] uppercase font-semibold text-[#64748B]">Turnaround Rate</span>
                    <p className="text-2xl font-light text-[#14181F] font-mono-tabular mt-1">
                      {labCompletionRate}%
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                    <span className="text-[11px] uppercase font-semibold text-[#64748B]">Total Lab Billing</span>
                    <p className="text-xl font-light text-[#14181F] font-mono-tabular mt-1">
                      PKR {allLabTestsStats.reduce((s, t) => s + t.revenue, 0).toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E5ECF4] text-[11px] uppercase text-[#64748B]">
                        <th className="py-2.5 px-3">Test Name</th>
                        <th className="py-2.5 px-3">Sample</th>
                        <th className="py-2.5 px-3">Reference</th>
                        <th className="py-2.5 px-3 text-right">TAT</th>
                        <th className="py-2.5 px-3 text-right">Price</th>
                        <th className="py-2.5 px-3 text-right">Orders</th>
                        <th className="py-2.5 px-3 text-right">Done / Pending</th>
                        <th className="py-2.5 px-3 text-right">Share</th>
                        <th className="py-2.5 px-3 text-right">Revenue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {allLabTestsStats.map((t) => (
                        <tr key={t.id} className="hover:bg-[#F8FAFC]">
                          <td className="py-3 px-3 font-semibold text-[#14181F]">{t.fullName}</td>
                          <td className="py-3 px-3 text-[#526071]">{t.sampleType}</td>
                          <td className="py-3 px-3 font-mono-tabular text-xs text-[#526071]">
                            {t.referenceRange} {t.unit !== '—' ? `(${t.unit})` : ''}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-tabular text-[#526071]">
                            {t.turnaroundHrs}h
                          </td>
                          <td className="py-3 px-3 text-right font-mono-tabular text-[#14181F]">
                            PKR {t.price.toLocaleString()}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-tabular font-bold text-[#14181F]">
                            {t.count}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-tabular text-xs text-[#526071]">
                            {t.completedCount} / {t.pendingCount}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-tabular text-[#4E69D6] font-semibold">
                            {t.sharePct}%
                          </td>
                          <td className="py-3 px-3 text-right font-mono-tabular font-semibold text-[#14181F]">
                            PKR {t.revenue.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {detailModal === 'doctors' && (
              <div className="space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                    <span className="text-[11px] uppercase font-semibold text-[#64748B]">Active Doctors</span>
                    <p className="text-2xl font-light text-[#14181F] font-mono-tabular mt-1">
                      {doctorMetrics.length}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                    <span className="text-[11px] uppercase font-semibold text-[#64748B]">Total Consultations</span>
                    <p className="text-2xl font-light text-[#14181F] font-mono-tabular mt-1">
                      {doctorMetrics.reduce((s, d) => s + d.visits, 0)}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                    <span className="text-[11px] uppercase font-semibold text-[#64748B]">Lab Tests Requested</span>
                    <p className="text-2xl font-light text-[#14181F] font-mono-tabular mt-1">
                      {doctorMetrics.reduce((s, d) => s + d.tests, 0)}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                    <span className="text-[11px] uppercase font-semibold text-[#64748B]">Consultation Fees</span>
                    <p className="text-xl font-light text-[#14181F] font-mono-tabular mt-1">
                      PKR {doctorMetrics.reduce((s, d) => s + d.consultationRevenue, 0).toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {doctorMetrics.map((doc) => (
                    <div
                      key={doc.id}
                      className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4] space-y-3"
                    >
                      <div>
                        <h4 className="text-sm font-bold text-[#14181F]">{doc.name}</h4>
                        <p className="text-xs text-[#526071]">{doc.specialization}</p>
                        <p className="text-[11px] font-mono-tabular text-[#64748B] mt-0.5">
                          Fee: PKR {doc.fee.toLocaleString()} / visit · {doc.phone}
                        </p>
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="text-[#526071]">Completion Rate</span>
                          <span className="font-mono-tabular font-semibold text-[#14181F]">
                            {doc.completionRate}%
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                          <div
                            className="h-full bg-[#14181F] rounded-full"
                            style={{ width: `${doc.completionRate}%` }}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-[#E5ECF4]">
                        <div>
                          <span className="text-[#64748B] block">Total Visits</span>
                          <span className="font-mono-tabular font-semibold text-[#14181F]">
                            {doc.visits} ({doc.completed} done)
                          </span>
                        </div>
                        <div>
                          <span className="text-[#64748B] block">Queue Active</span>
                          <span className="font-mono-tabular font-semibold text-[#14181F]">
                            {doc.checkedIn} in · {doc.scheduled} sched
                          </span>
                        </div>
                        <div>
                          <span className="text-[#64748B] block">Lab Orders</span>
                          <span className="font-mono-tabular font-semibold text-[#14181F]">
                            {doc.tests} tests
                          </span>
                        </div>
                        <div>
                          <span className="text-[#64748B] block">Fees Earned</span>
                          <span className="font-mono-tabular font-semibold text-[#4E69D6]">
                            PKR {doc.consultationRevenue.toLocaleString()}
                          </span>
                        </div>
                      </div>

                      <div className="pt-1 border-t border-[#E5ECF4]">
                        <span className="text-[10px] uppercase font-semibold text-[#64748B] block mb-1">
                          Clinic Shifts
                        </span>
                        <p className="text-[11px] font-mono-tabular text-[#526071]">
                          {doc.scheduleDays.length > 0 ? doc.scheduleDays.join(' · ') : 'Flexible shifts'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
