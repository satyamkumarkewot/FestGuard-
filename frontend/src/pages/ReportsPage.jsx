import React, { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Download, Printer, BarChart3 } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import api from '../api/client';
import Badge from '../components/Badge';
import LoadingSpinner from '../components/LoadingSpinner';
import { exportToCSV, extractErrorMessage, formatDateTime, formatINR, formatShortINR } from '../utils/format';

const TABS = [
  { id: 'budget', label: 'Budget Utilization' },
  { id: 'events', label: 'Event Expenditure' },
  { id: 'volunteers', label: 'Volunteer Allocation' },
  { id: 'resources', label: 'Resource Utilization' },
  { id: 'crises', label: 'Crisis History' },
];

export default function ReportsPage() {
  const { refreshTick } = useOutletContext();
  const [report, setReport] = useState(null);
  const [activeTab, setActiveTab] = useState('budget');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const res = await api.get('/reports/overview');
        if (active) setReport(res.data);
      } catch (err) {
        if (active) setError(extractErrorMessage(err, 'Failed to compile reports.'));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [refreshTick]);

  const handleExport = () => {
    if (!report) return;
    if (activeTab === 'budget') exportToCSV('festguard-budget-categories.csv', report.categoryBreakdown);
    if (activeTab === 'events') exportToCSV('festguard-event-expenditure.csv', report.eventExpenditure);
    if (activeTab === 'volunteers') exportToCSV('festguard-volunteer-allocation.csv', report.volunteerAllocation);
    if (activeTab === 'resources') exportToCSV('festguard-resource-utilization.csv', report.resourceUtilization);
    if (activeTab === 'crises') {
      exportToCSV(
        'festguard-crisis-history.csv',
        report.crisisHistory.map((a) => ({
          severity: a.severity,
          type: a.type,
          status: a.status,
          title: a.title,
          entityType: a.entityType,
          detectedAt: a.detectedAt,
          resolvedAt: a.resolvedAt || '',
        }))
      );
    }
  };

  if (loading) return <LoadingSpinner label="Generating live analytics reports..." fullHeight />;
  if (error || !report) {
    return <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 text-rose-700 text-sm">{error}</div>;
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap gap-2">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                activeTab === tab.id ? 'bg-navy-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-navy-900 text-white text-xs font-bold hover:bg-navy-800"
          >
            <Printer className="w-4 h-4" /> Print Report
          </button>
        </div>
      </div>

      {/* Print Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-navy-900 text-white flex items-center justify-center">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              {report.budgetSummary.festivalName} — {TABS.find((t) => t.id === activeTab)?.label}
            </h2>
            <p className="text-xs text-slate-500">Generated {formatDateTime(report.generatedAt)}</p>
          </div>
        </div>
        <div className="flex gap-5 text-right">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Spent / Budget</p>
            <p className="text-sm font-extrabold text-slate-900 tabular-nums">
              {formatINR(report.budgetSummary.totalActual)} / {formatINR(report.budgetSummary.totalBudget)}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Utilization</p>
            <p className="text-sm font-extrabold text-navy-800 tabular-nums">
              {report.budgetSummary.utilizationPct.toFixed(1)}%
            </p>
          </div>
        </div>
      </div>

      {/* Tab 1: Budget Utilization */}
      {activeTab === 'budget' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
            <h3 className="text-base font-bold text-slate-900 mb-4">Planned vs. Actual by Category</h3>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report.categoryBreakdown} margin={{ top: 10, right: 10, left: 0, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="category" tick={{ fontSize: 10, fill: '#475569' }} interval={0} angle={-15} textAnchor="end" height={60} />
                  <YAxis tickFormatter={formatShortINR} tick={{ fontSize: 11, fill: '#64748b' }} width={56} />
                  <Tooltip formatter={(v) => formatINR(v)} contentStyle={{ borderRadius: '12px' }} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="planned" name="Planned" fill="#cbd5e1" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="actual" name="Actual" fill="#0b1220" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-5 py-3">Category</th>
                    <th className="px-4 py-3 text-right">Items</th>
                    <th className="px-4 py-3 text-right">Planned</th>
                    <th className="px-4 py-3 text-right">Actual</th>
                    <th className="px-4 py-3 text-right">Variance</th>
                    <th className="px-4 py-3 text-right">Share of Spend</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.categoryBreakdown.map((c) => (
                    <tr key={c.category} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-semibold text-slate-900">{c.category}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-600">{c.count}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-600">{formatINR(c.planned)}</td>
                      <td className="px-4 py-3 text-right tabular-nums font-bold text-slate-900">{formatINR(c.actual)}</td>
                      <td className={`px-4 py-3 text-right tabular-nums font-semibold ${c.variance > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                        {c.variance > 0 ? '+' : ''}
                        {formatINR(c.variance)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700">{c.sharePct.toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Event-wise Expenditure */}
      {activeTab === 'events' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3">Event</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Planned Cap</th>
                  <th className="px-4 py-3 text-right">Actual Spent</th>
                  <th className="px-4 py-3 text-right">Variance</th>
                  <th className="px-4 py-3 text-right">Util %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.eventExpenditure.map((ev) => (
                  <tr key={ev.code} className="hover:bg-slate-50">
                    <td className="px-5 py-3">
                      <span className="font-bold text-navy-900 mr-2">{ev.code}</span>
                      <span className="font-medium text-slate-800">{ev.title}</span>
                    </td>
                    <td className="px-4 py-3"><Badge variant={ev.type}>{ev.type}</Badge></td>
                    <td className="px-4 py-3"><Badge variant={ev.status}>{ev.status}</Badge></td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-600">{formatINR(ev.plannedBudget)}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-bold text-slate-900">{formatINR(ev.actualExpense)}</td>
                    <td className={`px-4 py-3 text-right tabular-nums font-semibold ${ev.variance > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                      {ev.variance > 0 ? '+' : ''}
                      {formatINR(ev.variance)}
                    </td>
                    <td className={`px-4 py-3 text-right tabular-nums font-bold ${ev.utilizationPct > 100 ? 'text-rose-600' : 'text-slate-700'}`}>
                      {ev.utilizationPct.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Volunteer Allocation */}
      {activeTab === 'volunteers' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
            <h3 className="text-base font-bold text-slate-900 mb-4">Scheduled Hours vs. Cap</h3>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report.volunteerAllocation}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit="h" />
                  <Tooltip contentStyle={{ borderRadius: '12px' }} />
                  <Legend />
                  <Bar dataKey="totalHours" name="Scheduled Hours" fill="#1d4ed8" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="maxHours" name="Max Limit" fill="#cbd5e1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-5 py-3">Volunteer</th>
                    <th className="px-4 py-3">Role / Dept</th>
                    <th className="px-4 py-3">Availability</th>
                    <th className="px-4 py-3 text-right">Events</th>
                    <th className="px-4 py-3 text-right">Hours / Max</th>
                    <th className="px-4 py-3 text-right">Conflicts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.volunteerAllocation.map((v) => (
                    <tr key={v.code} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-semibold text-slate-900">{v.code} · {v.name}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{v.role} ({v.department})</td>
                      <td className="px-4 py-3"><Badge variant={v.availability}>{v.availability}</Badge></td>
                      <td className="px-4 py-3 text-right tabular-nums">{v.assignedEvents}</td>
                      <td className={`px-4 py-3 text-right tabular-nums font-semibold ${v.overloaded ? 'text-rose-600' : 'text-slate-800'}`}>
                        {v.totalHours}h / {v.maxHours}h
                      </td>
                      <td className="px-4 py-3 text-right">
                        {v.conflictsCount > 0 ? <Badge variant="Critical">{v.conflictsCount}</Badge> : <Badge variant="Resolved">0</Badge>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Resource Utilization */}
      {activeTab === 'resources' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3">Resource</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Condition</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-4 py-3 text-right">Peak Demand</th>
                  <th className="px-4 py-3 text-right">Peak Date</th>
                  <th className="px-4 py-3 text-right">Shortage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.resourceUtilization.map((r) => (
                  <tr key={r.code} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-semibold text-slate-900">{r.code} · {r.name}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{r.category}</td>
                    <td className="px-4 py-3"><Badge variant={r.condition}>{r.condition}</Badge></td>
                    <td className="px-4 py-3 text-right tabular-nums">{r.totalQuantity} {r.unit}</td>
                    <td className={`px-4 py-3 text-right tabular-nums font-bold ${r.hasDoubleBooking ? 'text-rose-600' : 'text-slate-900'}`}>
                      {r.peakConcurrent} ({r.peakUtilizationPct}%)
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-slate-500">{r.peakDate}</td>
                    <td className="px-4 py-3 text-right">
                      {r.shortage > 0 ? <Badge variant="Critical">-{r.shortage}</Badge> : <Badge variant="Resolved">OK</Badge>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 5: Crisis History */}
      {activeTab === 'crises' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
            <h3 className="text-base font-bold text-slate-900 mb-4">Alerts by Crisis Type</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report.crisisSummary}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="type" tick={{ fontSize: 10, fill: '#475569' }} interval={0} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip contentStyle={{ borderRadius: '12px' }} />
                  <Legend />
                  <Bar dataKey="active" name="Open / Active" fill="#e11d48" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="resolved" name="Resolved" fill="#059669" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-5 py-3">Alert</th>
                    <th className="px-4 py-3">Severity</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Detected</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.crisisHistory.map((a) => (
                    <tr key={a._id} className="hover:bg-slate-50">
                      <td className="px-5 py-3">
                        <p className="font-semibold text-slate-900">{a.title}</p>
                        <p className="text-xs text-slate-500 line-clamp-1">{a.message}</p>
                      </td>
                      <td className="px-4 py-3"><Badge variant={a.severity} dot>{a.severity}</Badge></td>
                      <td className="px-4 py-3 text-xs text-slate-600">{a.type}</td>
                      <td className="px-4 py-3"><Badge variant={a.status}>{a.status}</Badge></td>
                      <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDateTime(a.detectedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
