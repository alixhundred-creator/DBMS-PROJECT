import React from 'react';

const STATUS_STYLE: Record<string, string> = {
  Normal: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Completed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  'Checked-In': 'bg-[#14181F] text-white border-[#14181F]',
  Active: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Collected: 'bg-[#7B93F0]/15 text-[#3F59C9] border-[#7B93F0]/35',
  'Sample Collected': 'bg-[#7B93F0]/15 text-[#3F59C9] border-[#7B93F0]/35',
  'In Progress': 'bg-[#7B93F0]/15 text-[#3F59C9] border-[#7B93F0]/35',
  Scheduled: 'bg-[#7B93F0]/12 text-[#4E69D6] border-[#7B93F0]/30',
  Ordered: 'bg-amber-50 text-amber-800 border-amber-200',
  'Pending Collection': 'bg-[#D96B43]/12 text-[#B84E28] border-[#D96B43]/35',
  Low: 'bg-amber-50 text-amber-800 border-amber-200',
  High: 'bg-[#D96B43]/12 text-[#B84E28] border-[#D96B43]/35',
  Abnormal: 'bg-[#D96B43]/12 text-[#B84E28] border-[#D96B43]/35',
  Rejected: 'bg-rose-50 text-rose-800 border-rose-200',
  Cancelled: 'bg-rose-50 text-rose-800 border-rose-200',
  'No-Show': 'bg-slate-100 text-slate-600 border-slate-200',
  Inactive: 'bg-slate-100 text-slate-600 border-slate-200',
};

export const StatusLabel: React.FC<{ value: string }> = ({ value }) => {
  const cls = STATUS_STYLE[value] ?? 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 text-[11px] font-semibold rounded-full border whitespace-nowrap ${cls}`}
    >
      {value}
    </span>
  );
};
