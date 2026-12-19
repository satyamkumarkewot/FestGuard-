import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Menu, RefreshCw, ShieldAlert, Sparkles } from 'lucide-react';
import { formatShortINR } from '../utils/format';

const PAGE_TITLES = {
  '/': { title: 'Admin Dashboard', subtitle: '5,000 attendees · 50 volunteers · 10 venues · 30 events · Live Crisis Manager' },
  '/planner': { title: 'Crisis Planner & Revisions', subtitle: 'Process disruptions chronologically, inspect revised schedules & change log' },
  '/scoring': { title: 'Case Scoring (100 pts)', subtitle: 'Official hackathon rubric evaluation with zero credit for infeasible events' },
  '/venues': { title: 'Venue Management', subtitle: 'Monitor venue capacities, closures, operating costs, and booked slots' },
  '/budget': { title: 'Budget & Expenses', subtitle: 'Track planned vs actual spend and prevent overruns' },
  '/events': { title: 'Event Management', subtitle: 'Manage Technical, Cultural, and Sports events' },
  '/volunteers': { title: 'Volunteer Roster', subtitle: 'Assign responsibilities, monitor shifts & workload, and catch conflicts' },
  '/resources': { title: 'Resource Inventory', subtitle: 'Track stock, detect double bookings, and highlight shortages' },
  '/crises': { title: 'Crisis Detection Center', subtitle: 'Live automated monitoring across budget, staff, venues, and logistics' },
  '/recommendations': { title: 'AI Recommendations', subtitle: 'Actionable solutions powered by Gemini AI & Rule Engine' },
  '/reports': { title: 'Reports & Analytics', subtitle: 'Exportable breakdowns and festival crisis history' },
  '/settings': { title: 'Festival Settings', subtitle: 'Configure budget ceiling, alert thresholds, and schedule' },
};

export default function Topbar({ onMenuClick, headerStats, onQuickScan, scanning }) {
  const location = useLocation();
  const navigate = useNavigate();
  const meta = PAGE_TITLES[location.pathname] || { title: 'FestGuard', subtitle: 'Smart College Fest Crisis Manager' };

  const util = headerStats?.budgetUtilizationPct || 0;
  const barColor =
    util >= (headerStats?.criticalThreshold || 92)
      ? 'bg-rose-500'
      : util >= (headerStats?.warningThreshold || 80)
      ? 'bg-amber-500'
      : 'bg-emerald-500';

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 no-print">
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onMenuClick}
          className="lg:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100 transition-colors"
          aria-label="Open menu"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-extrabold text-slate-900 truncate leading-tight">
            {meta.title}
          </h1>
          <p className="hidden sm:block text-xs text-slate-500 truncate">{meta.subtitle}</p>
        </div>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
        {/* Mini Budget Gauge */}
        {headerStats && (
          <button
            onClick={() => navigate('/budget')}
            className="hidden md:flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 hover:border-slate-300 transition-colors"
          >
            <div className="text-right">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Budget Used
              </p>
              <p className="text-xs font-bold text-slate-900 tabular-nums leading-none">
                {formatShortINR(headerStats.totalExpenses)} / {formatShortINR(headerStats.totalBudget)}
              </p>
            </div>
            <div className="w-16">
              <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                  style={{ width: `${Math.min(100, util)}%` }}
                />
              </div>
              <p className="text-[10px] font-bold text-slate-600 tabular-nums text-right mt-0.5">
                {util.toFixed(1)}%
              </p>
            </div>
          </button>
        )}

        {/* Alert Status Pill */}
        {headerStats && (
          <button
            onClick={() => navigate('/crises')}
            className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
              headerStats.criticalAlerts > 0
                ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                : headerStats.activeAlerts > 0
                ? 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span className="tabular-nums">
              {headerStats.criticalAlerts > 0
                ? `${headerStats.criticalAlerts} Critical`
                : `${headerStats.activeAlerts} Alerts`}
            </span>
          </button>
        )}

        {/* Scan Button */}
        <button
          onClick={onQuickScan}
          disabled={scanning}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-navy-900 text-white text-xs font-semibold hover:bg-navy-800 disabled:opacity-60 transition-colors shadow-xs"
          title="Run real-time crisis scan"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">{scanning ? 'Scanning...' : 'Scan Crises'}</span>
        </button>

        {/* AI Shortcut */}
        <button
          onClick={() => navigate('/recommendations')}
          className="hidden xl:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-semibold hover:bg-indigo-100 transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>AI Advice</span>
        </button>
      </div>
    </header>
  );
}
