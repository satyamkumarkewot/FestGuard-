import React from 'react';

const VARIANTS = {
  // Severity
  Critical: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  Warning: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  Informational: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  High: 'bg-orange-50 text-orange-700 ring-orange-600/20',
  Medium: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  Low: 'bg-slate-100 text-slate-600 ring-slate-500/20',

  // Event Types
  Technical: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  Cultural: 'bg-violet-50 text-violet-700 ring-violet-600/20',
  Sports: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',

  // Statuses
  Active: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  Completed: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  Rescheduled: 'bg-amber-50 text-amber-700 ring-amber-600/25',
  Planned: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  Closed: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  'At Risk': 'bg-rose-50 text-rose-700 ring-rose-600/20',
  Cancelled: 'bg-slate-100 text-slate-500 ring-slate-400/20 line-through',
  Available: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  Busy: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  Unavailable: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  Paid: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  Pending: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  Approved: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  Overdue: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  Excellent: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  Good: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  Maintenance: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  Acknowledged: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  Resolved: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  New: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
  Accepted: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  Implemented: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  Dismissed: 'bg-slate-100 text-slate-500 ring-slate-400/20',
  'Gemini AI': 'bg-gradient-to-r from-indigo-50 to-purple-50 text-indigo-700 ring-indigo-500/25',
  'Rule Engine': 'bg-slate-100 text-slate-700 ring-slate-500/20',

  // Neutral
  navy: 'bg-navy-900 text-white ring-navy-700',
  neutral: 'bg-slate-100 text-slate-700 ring-slate-500/15',
};

export default function Badge({ children, variant, dot = false, className = '' }) {
  const key = variant || (typeof children === 'string' ? children : 'neutral');
  const style = VARIANTS[key] || VARIANTS.neutral;

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ring-1 ring-inset whitespace-nowrap ${style} ${className}`}
    >
      {dot && <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80" />}
      {children}
    </span>
  );
}
