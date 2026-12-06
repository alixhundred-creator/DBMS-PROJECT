import React, { useMemo, useState } from 'react';
import { ClipboardCheck, FlaskConical, TestTube2, X } from 'lucide-react';
import {
  LabSubTab,
  MediTraceDatabase,
  ResultFlag,
  SampleStatus,
  StaffRole,
  UserAccount,
} from '../types/meditrace';
import {
  createTestOrderRecord,
  enterLabResultRecord,
  updateSampleStatusRecord,
} from '../data/meditraceStore';
import { StatusLabel } from './StatusText';

interface LaboratoryModuleProps {
  db: MediTraceDatabase;
  user: UserAccount;
  activeSubTab: LabSubTab;
  onChangeSubTab: (tab: LabSubTab) => void;
  onUpdateDb: (nextDb: MediTraceDatabase) => void;
}

export const LaboratoryModule: React.FC<LaboratoryModuleProps> = ({
  db,
  user,
  activeSubTab,
  onChangeSubTab,
  onUpdateDb,
}) => {
  const role = user.role as StaffRole;
  const physicianRecord = db.physicians.find((p) => p.user_id === user.user_id);

  const canTests = role === 'Administrator' || role === 'Physician';
  const canSamplesAndResults = role === 'Administrator' || role === 'LabTechnician';

  const effectiveTab: LabSubTab =
    activeSubTab === 'tests' && !canTests
      ? 'samples'
      : (activeSubTab === 'samples' || activeSubTab === 'results') && !canSamplesAndResults
      ? 'tests'
      : activeSubTab;

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [selectedApptId, setSelectedApptId] = useState('');
  const [selectedTestId, setSelectedTestId] = useState('');
  const [clinicalNote, setClinicalNote] = useState('');
  const [sampleFilter, setSampleFilter] = useState<string>('ALL');

  const [resultOrderId, setResultOrderId] = useState('');
  const [resultValue, setResultValue] = useState('');
  const [resultFlag, setResultFlag] = useState<ResultFlag>('Normal');
  const [resultRemarks, setResultRemarks] = useState('');

  const eligibleVisits = useMemo(() => {
    return db.appointments
      .filter((a) => {
        const validStatus =
          a.status === 'Scheduled' || a.status === 'Checked-In' || a.status === 'Completed';
        if (!validStatus) return false;
        if (role === 'Physician' && physicianRecord) {
          return a.physician_id === physicianRecord.physician_id;
        }
        return true;
      })
      .sort((a, b) => b.appointment_date.localeCompare(a.appointment_date));
  }, [db.appointments, role, physicianRecord]);

  const visibleOrders = useMemo(() => {
    return db.orders.filter((o) =>
      role === 'Physician' && physicianRecord
        ? o.physician_id === physicianRecord.physician_id
        : true
    );
  }, [db.orders, role, physicianRecord]);

  const sortedSamples = useMemo(() => {
    const priority: Record<SampleStatus, number> = {
      'Pending Collection': 0,
      Collected: 1,
      'In Progress': 2,
      Rejected: 3,
      Completed: 4,
    };
    return [...db.samples]
      .filter((s) => (sampleFilter === 'ALL' ? true : s.status === sampleFilter))
      .sort((a, b) =>
        priority[a.status] !== priority[b.status]
          ? priority[a.status] - priority[b.status]
          : a.sample_id - b.sample_id
      );
  }, [db.samples, sampleFilter]);

  const collectedOrdersAwaitingResult = useMemo(() => {
    const completedResultOrderIds = new Set(db.results.map((r) => r.order_id));
    return db.orders.filter((o) => {
      if (completedResultOrderIds.has(o.order_id)) return false;
      const sample = db.samples.find((s) => s.order_id === o.order_id);
      return sample && (sample.status === 'Collected' || sample.status === 'In Progress');
    });
  }, [db.orders, db.samples, db.results]);

  const handleOrderTest = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const aid = Number(selectedApptId);
      const tid = Number(selectedTestId);
      if (!aid || !tid) throw new Error('Select both a clinic visit and a lab test.');
      const nextDb = createTestOrderRecord(db, {
        appointment_id: aid,
        test_type_id: tid,
        clinical_note: clinicalNote,
      });
      onUpdateDb(nextDb);
      setClinicalNote('');
      setFeedback({
        type: 'ok',
        text: 'Lab test ordered. A sample barcode awaiting collection was created automatically.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to order test.',
      });
    }
  };

  const handleSampleStatus = (sampleId: number, status: SampleStatus) => {
    try {
      const nextDb = updateSampleStatusRecord(db, sampleId, status, user.user_id);
      onUpdateDb(nextDb);
      setFeedback({ type: 'ok', text: `Sample updated to ${status}.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to update sample status.',
      });
    }
  };

  const handleSaveResult = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const oid = Number(resultOrderId);
      if (!oid || !resultValue.trim()) {
        throw new Error('Select an order and enter the test result value.');
      }
      const nextDb = enterLabResultRecord(db, {
        order_id: oid,
        result_value: resultValue,
        flag: resultFlag,
        remarks: resultRemarks,
        entered_by: user.user_id,
      });
      onUpdateDb(nextDb);
      setResultOrderId('');
      setResultValue('');
      setResultRemarks('');
      setFeedback({
        type: 'ok',
        text: 'Lab result saved. Sample and test order automatically marked Completed.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save result.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pt-1">
        <div>
          <h1 className="text-3xl font-light text-[#14181F] tracking-tight">Laboratory</h1>
          <p className="text-sm text-[#526071] mt-0.5">
            Tests, specimen barcodes, and verified diagnostic results
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-[#DCE4EE] rounded-full">
          {canTests && (
            <button
              type="button"
              onClick={() => onChangeSubTab('tests')}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                effectiveTab === 'tests'
                  ? 'bg-[#14181F] text-white'
                  : 'text-[#526071] hover:text-[#14181F]'
              }`}
            >
              <FlaskConical className="w-3.5 h-3.5" />
              <span>Tests</span>
            </button>
          )}
          {canSamplesAndResults && (
            <>
              <button
                type="button"
                onClick={() => onChangeSubTab('samples')}
                className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  effectiveTab === 'samples'
                    ? 'bg-[#14181F] text-white'
                    : 'text-[#526071] hover:text-[#14181F]'
                }`}
              >
                <TestTube2 className="w-3.5 h-3.5" />
                <span>Lab Samples</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeSubTab('results')}
                className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  effectiveTab === 'results'
                    ? 'bg-[#14181F] text-white'
                    : 'text-[#526071] hover:text-[#14181F]'
                }`}
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                <span>Results</span>
              </button>
            </>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border text-sm font-medium flex items-center justify-between gap-4 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {effectiveTab === 'tests' && canTests && (
        <div className="space-y-6">
          <section className="surface-card p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-[#14181F]">Order Lab Test</h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Assign a diagnostic test to a clinic visit; a barcoded sample is created automatically.
              </p>
            </div>
            <form onSubmit={handleOrderTest} className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">
                  Visit (Patient &amp; Date)
                </label>
                <select
                  value={selectedApptId}
                  onChange={(e) => setSelectedApptId(e.target.value)}
                  required
                  className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-white"
                >
                  <option value="">Choose visit...</option>
                  {eligibleVisits.map((a) => {
                    const pat = db.patients.find((p) => p.patient_id === a.patient_id);
                    const doc = db.physicians.find((d) => d.physician_id === a.physician_id);
                    return (
                      <option key={a.appointment_id} value={a.appointment_id}>
                        #{a.appointment_id} | {a.appointment_date} | {pat?.first_name} {pat?.last_name} ({doc?.full_name})
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">
                  Diagnostic Test
                </label>
                <select
                  value={selectedTestId}
                  onChange={(e) => setSelectedTestId(e.target.value)}
                  required
                  className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-white"
                >
                  <option value="">Choose test...</option>
                  {db.testTypes.map((t) => (
                    <option key={t.test_type_id} value={t.test_type_id}>
                      {t.test_name} ({t.sample_type} · PKR {t.price})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">
                  Clinical Note
                </label>
                <input
                  value={clinicalNote}
                  onChange={(e) => setClinicalNote(e.target.value)}
                  placeholder="Optional instructions"
                  className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F]"
                />
              </div>
              <div className="sm:col-span-3 flex justify-end">
                <button
                  type="submit"
                  className="px-6 py-2.5 text-sm font-semibold text-white bg-[#14181F] hover:bg-[#262D38] rounded-full cursor-pointer"
                >
                  Order Test
                </button>
              </div>
            </form>
          </section>

          <section className="surface-card p-6">
            <h2 className="text-base font-bold text-[#14181F] mb-4">Tests Ordered</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5ECF4] text-[11px] uppercase text-[#64748B]">
                    <th className="py-2.5 px-3">Order Ref</th>
                    <th className="py-2.5 px-3">Patient</th>
                    <th className="py-2.5 px-3">Test</th>
                    <th className="py-2.5 px-3">Ordering Physician</th>
                    <th className="py-2.5 px-3">Visit Date</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Clinical Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {visibleOrders.map((o) => {
                    const appt = db.appointments.find((a) => a.appointment_id === o.appointment_id);
                    const pat = appt
                      ? db.patients.find((p) => p.patient_id === appt.patient_id)
                      : undefined;
                    const doc = db.physicians.find((d) => d.physician_id === o.physician_id);
                    const tt = db.testTypes.find((t) => t.test_type_id === o.test_type_id);
                    return (
                      <tr key={o.order_id} className="hover:bg-[#F8FAFC]">
                        <td className="py-2.5 px-3 font-mono-tabular font-semibold text-[#14181F]">
                          {o.order_ref}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-[#14181F]">
                          {pat ? `${pat.first_name} ${pat.last_name}` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-[#526071]">{tt?.test_name ?? '—'}</td>
                        <td className="py-2.5 px-3 text-[#526071]">{doc?.full_name ?? '—'}</td>
                        <td className="py-2.5 px-3 font-mono-tabular text-[#526071]">
                          {appt?.appointment_date ?? o.ordered_at}
                        </td>
                        <td className="py-2.5 px-3">
                          <StatusLabel value={o.status} />
                        </td>
                        <td className="py-2.5 px-3 text-xs text-[#64748B]">
                          {o.clinical_note ?? '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {effectiveTab === 'samples' && canSamplesAndResults && (
        <section className="surface-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-[#14181F]">Lab Samples Board</h2>
              <p className="text-xs text-[#64748B]">
                Track specimen barcodes from pending collection through completion.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F1F5F9] rounded-full">
              {['ALL', 'Pending Collection', 'Collected', 'In Progress', 'Completed', 'Rejected'].map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setSampleFilter(st)}
                    className={`px-3 py-1 text-xs font-medium rounded-full cursor-pointer whitespace-nowrap ${
                      sampleFilter === st
                        ? 'bg-[#14181F] text-white'
                        : 'text-[#526071] hover:text-[#14181F]'
                    }`}
                  >
                    {st === 'ALL' ? 'All' : st}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5ECF4] text-[11px] uppercase text-[#64748B]">
                  <th className="py-2.5 px-3">Barcode</th>
                  <th className="py-2.5 px-3">Order Ref</th>
                  <th className="py-2.5 px-3">Patient</th>
                  <th className="py-2.5 px-3">Test</th>
                  <th className="py-2.5 px-3">Specimen</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Collected At</th>
                  <th className="py-2.5 px-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {sortedSamples.map((s) => {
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
                      <td className="py-2.5 px-3 font-medium text-[#14181F]">
                        {pat ? `${pat.first_name} ${pat.last_name}` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-[#526071]">{tt?.test_name ?? '—'}</td>
                      <td className="py-2.5 px-3 text-[#526071]">{tt?.sample_type ?? '—'}</td>
                      <td className="py-2.5 px-3">
                        <StatusLabel value={s.status} />
                      </td>
                      <td className="py-2.5 px-3 font-mono-tabular text-xs text-[#64748B]">
                        {s.collected_at ?? '—'}
                      </td>
                      <td className="py-2.5 px-3">
                        {s.status === 'Completed' ? (
                          <span className="text-xs text-[#8492A6] font-medium">Locked</span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSampleStatus(s.sample_id, 'Collected')}
                              className="px-3 py-1 text-xs font-medium border border-[#7B93F0]/50 bg-[#7B93F0]/12 text-[#3F59C9] rounded-full hover:bg-[#7B93F0]/22 cursor-pointer"
                            >
                              Collected
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSampleStatus(s.sample_id, 'In Progress')}
                              className="px-3 py-1 text-xs font-medium border border-[#D4DDE8] bg-white text-[#526071] rounded-full hover:border-[#14181F] cursor-pointer"
                            >
                              In Progress
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSampleStatus(s.sample_id, 'Rejected')}
                              className="px-3 py-1 text-xs font-medium border border-[#D96B43]/40 bg-[#D96B43]/12 text-[#B84E28] rounded-full hover:bg-[#D96B43]/22 cursor-pointer"
                            >
                              Rejected
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {effectiveTab === 'results' && canSamplesAndResults && (
        <div className="space-y-6">
          <section className="surface-card p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-[#14181F]">Enter Lab Result</h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Only samples marked Collected or In Progress appear here. Saving completes both the sample and test order.
              </p>
            </div>
            <form onSubmit={handleSaveResult} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">
                  Test Order
                </label>
                <select
                  value={resultOrderId}
                  onChange={(e) => setResultOrderId(e.target.value)}
                  required
                  className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-white"
                >
                  <option value="">Choose collected order...</option>
                  {collectedOrdersAwaitingResult.map((o) => {
                    const appt = db.appointments.find((a) => a.appointment_id === o.appointment_id);
                    const pat = appt
                      ? db.patients.find((p) => p.patient_id === appt.patient_id)
                      : undefined;
                    const tt = db.testTypes.find((t) => t.test_type_id === o.test_type_id);
                    return (
                      <option key={o.order_id} value={o.order_id}>
                        {o.order_ref} | {pat?.first_name} {pat?.last_name} | {tt?.test_name}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">
                  Result Value
                </label>
                <input
                  value={resultValue}
                  onChange={(e) => setResultValue(e.target.value)}
                  placeholder="e.g. 13.4 or Negative"
                  required
                  className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">
                  Flag
                </label>
                <select
                  value={resultFlag}
                  onChange={(e) => setResultFlag(e.target.value as ResultFlag)}
                  className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-white"
                >
                  <option value="Normal">Normal</option>
                  <option value="Low">Low</option>
                  <option value="High">High</option>
                  <option value="Abnormal">Abnormal</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-[#526071] mb-1">
                  Remarks
                </label>
                <input
                  value={resultRemarks}
                  onChange={(e) => setResultRemarks(e.target.value)}
                  placeholder="Optional technician note"
                  className="w-full px-3.5 py-2 text-sm border border-[#D4DDE8] rounded-xl bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#14181F]"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
                <button
                  type="submit"
                  className="px-6 py-2.5 text-sm font-semibold text-white bg-[#14181F] hover:bg-[#262D38] rounded-full cursor-pointer"
                >
                  Save Result
                </button>
              </div>
            </form>
          </section>

          <section className="surface-card p-6">
            <h2 className="text-base font-bold text-[#14181F] mb-4">Completed Results</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5ECF4] text-[11px] uppercase text-[#64748B]">
                    <th className="py-2.5 px-3">Order Ref</th>
                    <th className="py-2.5 px-3">Patient</th>
                    <th className="py-2.5 px-3">Test</th>
                    <th className="py-2.5 px-3">Value</th>
                    <th className="py-2.5 px-3">Flag</th>
                    <th className="py-2.5 px-3">Remarks</th>
                    <th className="py-2.5 px-3">Entered At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {db.results.map((r) => {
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
                        <td className="py-2.5 px-3 font-medium text-[#14181F]">
                          {pat ? `${pat.first_name} ${pat.last_name}` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-[#526071]">{tt?.test_name ?? '—'}</td>
                        <td className="py-2.5 px-3 font-mono-tabular">
                          {r.result_value} {tt?.unit ?? ''}
                        </td>
                        <td className="py-2.5 px-3">
                          <StatusLabel value={r.flag} />
                        </td>
                        <td className="py-2.5 px-3 text-[#526071]">{r.remarks ?? '—'}</td>
                        <td className="py-2.5 px-3 font-mono-tabular text-xs text-[#64748B]">
                          {r.entered_at}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
