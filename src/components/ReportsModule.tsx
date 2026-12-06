import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, Printer } from 'lucide-react';
import { MediTraceDatabase, ReportSubTab } from '../types/meditrace';
import { exportRowsToExcelCsv } from '../data/meditraceStore';
import { StatusLabel } from './StatusText';

interface ReportsModuleProps {
  db: MediTraceDatabase;
}

export const ReportsModule: React.FC<ReportsModuleProps> = ({ db }) => {
  const [subTab, setSubTab] = useState<ReportSubTab>('patient');

  const patientReportRows = useMemo(() => {
    return [...db.patients]
      .sort((a, b) => b.registered_at.localeCompare(a.registered_at))
      .map((p) => {
        const visits = db.appointments.filter((a) => a.patient_id === p.patient_id).length;
        return {
          patient_id: p.patient_id,
          name: `${p.first_name} ${p.last_name}`,
          dob: p.date_of_birth,
          gender: p.gender,
          phone: p.phone,
          email: p.email ?? '—',
          visits,
          registered_at: p.registered_at,
        };
      });
  }, [db.patients, db.appointments]);

  const labReportRows = useMemo(() => {
    return [...db.orders]
      .sort((a, b) => b.ordered_at.localeCompare(a.ordered_at))
      .map((o) => {
        const appt = db.appointments.find((a) => a.appointment_id === o.appointment_id);
        const pat = appt
          ? db.patients.find((p) => p.patient_id === appt.patient_id)
          : undefined;
        const tt = db.testTypes.find((t) => t.test_type_id === o.test_type_id);
        const doc = db.physicians.find((d) => d.physician_id === o.physician_id);
        const res = db.results.find((r) => r.order_id === o.order_id);
        return {
          order_ref: o.order_ref,
          patient: pat ? `${pat.first_name} ${pat.last_name}` : '—',
          test_name: tt?.test_name ?? '—',
          physician: doc?.full_name ?? '—',
          status: o.status,
          result: res ? `${res.result_value} (${res.flag})` : 'Pending',
          ordered_at: o.ordered_at,
        };
      });
  }, [db.orders, db.appointments, db.patients, db.testTypes, db.physicians, db.results]);

  const revenueReportRows = useMemo(() => {
    const priceMap = new Map(db.testTypes.map((t) => [t.test_type_id, t.price]));
    const byMonth = new Map<string, { month: string; testsSold: number; completed: number; revenue: number }>();

    for (const o of db.orders) {
      if (o.status === 'Cancelled') continue;
      const month = o.ordered_at.slice(0, 7);
      const cur = byMonth.get(month) ?? { month, testsSold: 0, completed: 0, revenue: 0 };
      cur.testsSold += 1;
      if (o.status === 'Completed') cur.completed += 1;
      cur.revenue += priceMap.get(o.test_type_id) ?? 0;
      byMonth.set(month, cur);
    }
    return Array.from(byMonth.values()).sort((a, b) => b.month.localeCompare(a.month));
  }, [db.orders, db.testTypes]);

  const totalRevenue = revenueReportRows.reduce((s, r) => s + r.revenue, 0);

  const handleExportExcel = () => {
    if (subTab === 'patient') {
      exportRowsToExcelCsv(
        'meditrace_patient_reports.csv',
        ['Patient ID', 'Full Name', 'Date of Birth', 'Gender', 'Phone', 'Email', 'Total Visits', 'Registered At'],
        patientReportRows.map((r) => [
          r.patient_id,
          r.name,
          r.dob,
          r.gender,
          r.phone,
          r.email,
          r.visits,
          r.registered_at,
        ])
      );
    } else if (subTab === 'lab') {
      exportRowsToExcelCsv(
        'meditrace_lab_test_reports.csv',
        ['Order Ref', 'Patient', 'Test Name', 'Physician', 'Status', 'Result', 'Ordered At'],
        labReportRows.map((r) => [
          r.order_ref,
          r.patient,
          r.test_name,
          r.physician,
          r.status,
          r.result,
          r.ordered_at,
        ])
      );
    } else {
      exportRowsToExcelCsv(
        'meditrace_revenue_reports.csv',
        ['Month', 'Tests Ordered', 'Tests Completed', 'Estimated Revenue (PKR)'],
        revenueReportRows.map((r) => [r.month, r.testsSold, r.completed, r.revenue])
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-end justify-between gap-4 pt-1">
        <div>
          <h1 className="text-3xl font-light text-[#14181F] tracking-tight">Reports</h1>
          <p className="text-sm text-[#526071] mt-0.5">
            Patient, lab test, and revenue reports with PDF and Excel export
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-[#DCE4EE] rounded-full">
          <button
            type="button"
            onClick={() => setSubTab('patient')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'patient'
                ? 'bg-[#14181F] text-white'
                : 'text-[#526071] hover:text-[#14181F]'
            }`}
          >
            Patient Reports
          </button>
          <button
            type="button"
            onClick={() => setSubTab('lab')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'lab'
                ? 'bg-[#14181F] text-white'
                : 'text-[#526071] hover:text-[#14181F]'
            }`}
          >
            Lab Test Reports
          </button>
          <button
            type="button"
            onClick={() => setSubTab('revenue')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'revenue'
                ? 'bg-[#14181F] text-white'
                : 'text-[#526071] hover:text-[#14181F]'
            }`}
          >
            Revenue Reports
          </button>
        </div>
      </div>

      <section className="surface-card p-6 space-y-5 print-card">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5ECF4] pb-4">
          <div>
            <h2 className="text-lg font-bold text-[#14181F]">
              {subTab === 'patient'
                ? 'Patient Reports'
                : subTab === 'lab'
                ? 'Lab Test Reports'
                : 'Revenue Reports'}
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Generated {new Date().toLocaleDateString()} · MediTrace Clinic Management System
            </p>
          </div>

          <div className="no-print flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#14181F] hover:bg-[#262D38] rounded-full transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export Excel (.csv)</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#14181F] bg-white border border-[#D4DDE8] hover:border-[#14181F] rounded-full transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Export PDF</span>
            </button>
          </div>
        </div>

        {subTab === 'patient' && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5ECF4] text-[11px] uppercase text-[#64748B]">
                  <th className="py-2.5 px-3">Patient ID</th>
                  <th className="py-2.5 px-3">Full Name</th>
                  <th className="py-2.5 px-3">Date of Birth</th>
                  <th className="py-2.5 px-3">Gender</th>
                  <th className="py-2.5 px-3">Phone</th>
                  <th className="py-2.5 px-3">Email</th>
                  <th className="py-2.5 px-3 text-right">Visits</th>
                  <th className="py-2.5 px-3">Registered</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {patientReportRows.map((r) => (
                  <tr key={r.patient_id} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 px-3 font-mono-tabular">#{r.patient_id}</td>
                    <td className="py-2.5 px-3 font-semibold text-[#14181F]">{r.name}</td>
                    <td className="py-2.5 px-3 font-mono-tabular text-[#526071]">{r.dob}</td>
                    <td className="py-2.5 px-3 text-[#526071]">{r.gender}</td>
                    <td className="py-2.5 px-3 font-mono-tabular text-[#526071]">{r.phone}</td>
                    <td className="py-2.5 px-3 text-[#526071]">{r.email}</td>
                    <td className="py-2.5 px-3 font-mono-tabular text-right font-semibold">{r.visits}</td>
                    <td className="py-2.5 px-3 font-mono-tabular text-[#526071]">{r.registered_at}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {subTab === 'lab' && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5ECF4] text-[11px] uppercase text-[#64748B]">
                  <th className="py-2.5 px-3">Order Ref</th>
                  <th className="py-2.5 px-3">Patient</th>
                  <th className="py-2.5 px-3">Test Name</th>
                  <th className="py-2.5 px-3">Physician</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Result</th>
                  <th className="py-2.5 px-3">Ordered At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {labReportRows.map((r) => (
                  <tr key={r.order_ref} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 px-3 font-mono-tabular font-semibold text-[#14181F]">{r.order_ref}</td>
                    <td className="py-2.5 px-3 font-medium text-[#14181F]">{r.patient}</td>
                    <td className="py-2.5 px-3 text-[#526071]">{r.test_name}</td>
                    <td className="py-2.5 px-3 text-[#526071]">{r.physician}</td>
                    <td className="py-2.5 px-3">
                      <StatusLabel value={r.status} />
                    </td>
                    <td className="py-2.5 px-3 font-mono-tabular text-xs">{r.result}</td>
                    <td className="py-2.5 px-3 font-mono-tabular text-[#526071]">{r.ordered_at}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {subTab === 'revenue' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                <span className="text-xs uppercase font-semibold text-[#64748B]">Total Diagnostic Revenue</span>
                <p className="text-2xl font-light text-[#14181F] font-mono-tabular mt-1">
                  PKR {totalRevenue.toLocaleString()}
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                <span className="text-xs uppercase font-semibold text-[#64748B]">Total Tests Billed</span>
                <p className="text-2xl font-light text-[#14181F] font-mono-tabular mt-1">
                  {db.orders.filter((o) => o.status !== 'Cancelled').length}
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E5ECF4]">
                <span className="text-xs uppercase font-semibold text-[#64748B]">Completed Tests</span>
                <p className="text-2xl font-light text-[#14181F] font-mono-tabular mt-1">
                  {db.orders.filter((o) => o.status === 'Completed').length}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5ECF4] text-[11px] uppercase text-[#64748B]">
                    <th className="py-2.5 px-3">Month</th>
                    <th className="py-2.5 px-3 text-right">Tests Ordered</th>
                    <th className="py-2.5 px-3 text-right">Tests Completed</th>
                    <th className="py-2.5 px-3 text-right">Estimated Revenue (PKR)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {revenueReportRows.map((r) => (
                    <tr key={r.month} className="hover:bg-[#F8FAFC]">
                      <td className="py-2.5 px-3 font-mono-tabular font-semibold">{r.month}</td>
                      <td className="py-2.5 px-3 font-mono-tabular text-right">{r.testsSold}</td>
                      <td className="py-2.5 px-3 font-mono-tabular text-right">{r.completed}</td>
                      <td className="py-2.5 px-3 font-mono-tabular text-right font-semibold text-[#14181F]">
                        PKR {r.revenue.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
