import React, { useEffect, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import {
  Wallet,
  TrendingDown,
  PiggyBank,
  Gauge,
  CalendarRange,
  Users,
  ShieldAlert,
  ArrowRight,
  Sparkles,
  AlertTriangle,
  Boxes,
  Building2,
  CheckCircle2,
  RefreshCw,
  XCircle,
  Trophy,
  GitBranch,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
} from 'recharts';
import api from '../api/client';
import StatCard from '../components/StatCard';
import Badge from '../components/Badge';
import LoadingSpinner from '../components/LoadingSpinner';
import { extractErrorMessage, formatDate, formatINR, formatShortINR } from '../utils/format';

const STATUS_COLORS = {
  Active: '#059669',
  Planned: '#2563eb',
  Completed: '#64748b',
  Rescheduled: '#d97706',
  'At Risk': '#e11d48',
  Cancelled: '#94a3b8',
};

const CAT_COLORS = ['#0f172a', '#2563eb', '#4f46e5', '#0d9488', '#d97706', '#e11d48', '#7c3aed', '#64748b'];

export default function DashboardPage() {
  const navigate = useNavigate();
  const { refreshTick } = useOutletContext();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const res = await api.get('/dashboard/summary');
        if (active) setData(res.data);
      } catch (err) {
        if (active) setError(extractErrorMessage(err, 'Unable to load dashboard metrics.'));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [refreshTick]);

  if (loading) return <LoadingSpinner label="Aggregating live festival telemetry..." fullHeight />;

  if (error || !data) {
    return (
      <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 text-rose-700 text-sm font-medium">
        {error || 'No dashboard data available.'}
      </div>
    );
  }

  const { festival, kpis, score, validation, charts, recentAlerts, recentExpenses, topRecommendations } = data;
  const utilColor =
    kpis.budgetUtilizationPct >= festival.lowBudgetCriticalPct
      ? 'bg-rose-500'
      : kpis.budgetUtilizationPct >= festival.lowBudgetWarningPct
      ? 'bg-amber-500'
      : 'bg-emerald-500';

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Festival Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-navy-900 via-navy-800 to-navy-700 text-white p-6 shadow-lg">
        <div className="absolute right-0 top-0 bottom-0 w-72 bg-gradient-to-l from-blue-500/15 to-transparent pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-300 uppercase tracking-wider">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Live Festival Operations · {festival.edition}
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold mt-1">{festival.name}</h2>
            <p className="text-sm text-slate-300 mt-1">
              {(kpis.totalAttendees || 5000).toLocaleString('en-IN')} attendees · {kpis.totalVolunteers} volunteers · {kpis.totalVenues} venues · {kpis.totalEvents} events · Update #{festival.currentUpdateNumber || 0}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {score && (
              <button
                onClick={() => navigate('/scoring')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-navy-950 text-xs font-extrabold shadow-md transition-colors"
              >
                <Trophy className="w-4 h-4" />
                Score: {score.totalScore.toFixed(1)}/100
              </button>
            )}
            <button
              onClick={() => navigate('/planner')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-bold transition-colors"
            >
              <GitBranch className="w-4 h-4 text-blue-300" />
              Crisis Planner
            </button>
            <button
              onClick={() => navigate('/crises')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold shadow-md transition-colors"
            >
              <ShieldAlert className="w-4 h-4" />
              {kpis.criticalAlerts} Critical
            </button>
          </div>
        </div>
      </div>

      {/* Primary KPI Grid — Budget & Funds */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Revised / Initial Budget"
          value={formatINR(kpis.revisedBudget ?? kpis.totalBudget)}
          subtext={`Initial: ${formatINR(kpis.initialBudget ?? 500000)}`}
          icon={Wallet}
          accent="navy"
          onClick={() => navigate('/planner')}
        />
        <StatCard
          label="Total Spending"
          value={formatINR(kpis.totalSpending ?? kpis.totalExpenses)}
          subtext={
            (kpis.totalSpending ?? kpis.totalExpenses) > (kpis.revisedBudget ?? kpis.totalBudget)
              ? 'Exceeds revised budget!'
              : 'Within revised budget cap'
          }
          icon={TrendingDown}
          accent={(kpis.totalSpending ?? kpis.totalExpenses) > (kpis.revisedBudget ?? kpis.totalBudget) ? 'rose' : 'blue'}
          onClick={() => navigate('/budget')}
        />
        <StatCard
          label="Remaining Funds"
          value={formatINR(kpis.remainingFunds ?? kpis.remainingBudget)}
          subtext={(kpis.remainingFunds ?? kpis.remainingBudget) < 0 ? 'Budget exceeded!' : 'Available buffer'}
          icon={PiggyBank}
          accent={(kpis.remainingFunds ?? kpis.remainingBudget) < 0 ? 'rose' : kpis.budgetUtilizationPct >= festival.lowBudgetWarningPct ? 'amber' : 'emerald'}
          onClick={() => navigate('/budget')}
        />
        <StatCard
          label="Budget Utilization"
          value={`${kpis.budgetUtilizationPct.toFixed(1)}%`}
          subtext={validation?.isValid ? 'All hard constraints valid' : `${validation?.totalHardViolations || 0} violation(s)`}
          icon={Gauge}
          accent={
            kpis.budgetUtilizationPct >= festival.lowBudgetCriticalPct
              ? 'rose'
              : kpis.budgetUtilizationPct >= festival.lowBudgetWarningPct
              ? 'amber'
              : 'emerald'
          }
          progress={kpis.budgetUtilizationPct}
          progressColor={utilColor}
          onClick={() => navigate('/budget')}
        />
      </div>

      {/* Required Official Crisis Manager Metrics — Events, Venues & Volunteers */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
        <div
          onClick={() => navigate('/events')}
          className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs cursor-pointer hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">Total Events</span>
            <CalendarRange className="w-4 h-4 text-navy-700" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">{kpis.totalEvents}</p>
        </div>
        <div
          onClick={() => navigate('/events')}
          className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs cursor-pointer hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">Completed</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-emerald-700 tabular-nums">{kpis.completedEvents ?? 0}</p>
        </div>
        <div
          onClick={() => navigate('/planner')}
          className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs cursor-pointer hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">Rescheduled</span>
            <RefreshCw className="w-4 h-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-amber-700 tabular-nums">{kpis.rescheduledEvents ?? 0}</p>
        </div>
        <div
          onClick={() => navigate('/planner')}
          className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs cursor-pointer hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">Cancelled</span>
            <XCircle className="w-4 h-4 text-rose-500" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-rose-600 tabular-nums">{kpis.cancelledEvents ?? 0}</p>
        </div>
        <div
          onClick={() => navigate('/venues')}
          className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs cursor-pointer hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">Open Venues</span>
            <Building2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-emerald-700 tabular-nums">{kpis.availableVenues ?? 0}</p>
        </div>
        <div
          onClick={() => navigate('/venues')}
          className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs cursor-pointer hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">Closed Venues</span>
            <Building2 className="w-4 h-4 text-rose-500" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-rose-600 tabular-nums">{kpis.closedVenues ?? 0}</p>
        </div>
        <div
          onClick={() => navigate('/volunteers')}
          className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs cursor-pointer hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">Assigned Vol.</span>
            <Users className="w-4 h-4 text-blue-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-blue-700 tabular-nums">{kpis.assignedVolunteers ?? 0}</p>
        </div>
        <div
          onClick={() => navigate('/volunteers')}
          className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs cursor-pointer hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">Unassigned Vol.</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-700 tabular-nums">{kpis.unassignedVolunteers ?? 0}</p>
        </div>
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Budget Distribution by Event Type */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Budget vs. Actual by Event Type</h3>
              <p className="text-xs text-slate-500">Planned event caps compared against logged expenses</p>
            </div>
            <button
              onClick={() => navigate('/reports')}
              className="text-xs font-semibold text-navy-700 hover:text-navy-900 flex items-center gap-1"
            >
              Details <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.budgetByType} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="type" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={formatShortINR}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  formatter={(v) => formatINR(v)}
                  contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 8px 24px rgba(15,23,42,0.08)' }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="plannedBudget" name="Planned Cap" fill="#cbd5e1" radius={[8, 8, 0, 0]} maxBarSize={44} />
                <Bar dataKey="actualExpense" name="Actual Spent" fill="#0b1220" radius={[8, 8, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Event Status Distribution */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Event Status Breakdown</h3>
              <p className="text-xs text-slate-500">Live distribution across {kpis.totalEvents} festival events</p>
            </div>
            <button
              onClick={() => navigate('/events')}
              className="text-xs font-semibold text-navy-700 hover:text-navy-900 flex items-center gap-1"
            >
              View all <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-56 flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.eventStatusDistribution}
                  cx="50%"
                  cy="50%"
                  innerRadius={58}
                  outerRadius={88}
                  paddingAngle={3}
                  dataKey="value"
                >
                  {charts.eventStatusDistribution.map((entry) => (
                    <Cell key={entry.name} fill={STATUS_COLORS[entry.name] || '#64748b'} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v, name) => [`${v} events`, name]}
                  contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            {charts.eventStatusDistribution.map((item) => (
              <div key={item.name} className="flex items-center gap-1.5 text-xs text-slate-600">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: STATUS_COLORS[item.name] || '#64748b' }}
                />
                <span className="font-medium">{item.name}</span>
                <span className="font-bold text-slate-900 tabular-nums">{item.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Category Distribution */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <div className="mb-4">
            <h3 className="text-base font-bold text-slate-900">Spend by Expense Category</h3>
            <p className="text-xs text-slate-500">Top cost drivers across festival operations</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={charts.budgetByCategory.slice(0, 7)}
                layout="vertical"
                margin={{ top: 0, right: 16, left: 10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" tickFormatter={formatShortINR} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis
                  type="category"
                  dataKey="category"
                  width={130}
                  tick={{ fontSize: 11, fill: '#334155' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip formatter={(v) => formatINR(v)} contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }} />
                <Bar dataKey="actual" name="Actual Spend" radius={[0, 8, 8, 0]} maxBarSize={22}>
                  {charts.budgetByCategory.slice(0, 7).map((entry, idx) => (
                    <Cell key={entry.category} fill={CAT_COLORS[idx % CAT_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Cumulative Spend Curve */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <div className="mb-4">
            <h3 className="text-base font-bold text-slate-900">Cumulative Spend Trend</h3>
            <p className="text-xs text-slate-500">Total actual expenses approaching {formatINR(kpis.totalBudget)} limit</p>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.spendTimeline} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="spendGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1d4ed8" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#1d4ed8" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={(d) => d.slice(5)}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={formatShortINR}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  formatter={(v) => formatINR(v)}
                  labelFormatter={formatDate}
                  contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }}
                />
                <Area
                  type="monotone"
                  dataKey="cumulative"
                  name="Cumulative Spend"
                  stroke="#1d4ed8"
                  strokeWidth={2.5}
                  fill="url(#spendGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Feed: Active Alerts & Recent Expenses + Top AI Tips */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Active Crisis Alerts */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-500" />
              Active Crisis Alerts
            </h3>
            <button
              onClick={() => navigate('/crises')}
              className="text-xs font-semibold text-navy-700 hover:text-navy-900 flex items-center gap-1"
            >
              Manage all <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {recentAlerts.length === 0 ? (
            <p className="text-sm text-emerald-700 bg-emerald-50 rounded-xl p-4">
              All clear — no active crises detected.
            </p>
          ) : (
            <div className="space-y-2.5">
              {recentAlerts.map((a) => (
                <div
                  key={a._id}
                  onClick={() => navigate('/crises')}
                  className="p-3.5 rounded-xl border border-slate-200/80 hover:border-slate-300 hover:bg-slate-50/70 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <Badge variant={a.severity} dot>
                        {a.severity}
                      </Badge>
                      <span className="text-xs font-semibold text-slate-500 truncate">{a.type}</span>
                    </div>
                  </div>
                  <p className="text-sm font-bold text-slate-900">{a.title}</p>
                  <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">{a.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Stack: Recent Expenses + Quick AI Advice */}
        <div className="lg:col-span-6 space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-slate-900">Recent Expenses</h3>
              <button
                onClick={() => navigate('/budget')}
                className="text-xs font-semibold text-navy-700 hover:text-navy-900 flex items-center gap-1"
              >
                Open ledger <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {recentExpenses.map((e) => (
                <div key={e._id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{e.title}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {e.category} {e.event ? `· ${e.event.code}` : '· General Ops'}
                    </p>
                  </div>
                  <div className="text-right shrink-0 flex items-center gap-2.5">
                    <Badge variant={e.paymentStatus}>{e.paymentStatus}</Badge>
                    <span className="text-sm font-bold text-slate-900 tabular-nums">
                      {formatINR(e.actualAmount)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-gradient-to-br from-indigo-50 via-white to-blue-50 rounded-2xl border border-indigo-200/70 p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-navy-900 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                Top Crisis Mitigation Tips
              </h3>
              <button
                onClick={() => navigate('/recommendations')}
                className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 flex items-center gap-1"
              >
                View all <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {topRecommendations.length === 0 ? (
              <p className="text-xs text-slate-600">
                Open AI Recommendations to generate fresh mitigation advice.
              </p>
            ) : (
              <div className="space-y-2">
                {topRecommendations.slice(0, 3).map((rec) => (
                  <div
                    key={rec._id}
                    onClick={() => navigate('/recommendations')}
                    className="p-3 rounded-xl bg-white/90 border border-indigo-100 hover:border-indigo-300 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900 truncate">{rec.title}</p>
                      <Badge variant={rec.priority}>{rec.priority}</Badge>
                    </div>
                    <p className="text-[11px] text-indigo-700 font-medium mt-1">{rec.estimatedImpact}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
