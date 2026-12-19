import React, { useEffect, useState } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import { Trophy, CheckCircle2, AlertTriangle, ArrowRight, ShieldCheck } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import api from '../api/client';
import Badge from '../components/Badge';
import LoadingSpinner from '../components/LoadingSpinner';
import { extractErrorMessage } from '../utils/format';

const BAR_COLORS = ['#0b1220', '#059669', '#2563eb', '#d97706', '#4f46e5'];

export default function ScoringPage() {
  const { refreshTick } = useOutletContext();
  const navigate = useNavigate();
  const [score, setScore] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const res = await api.get('/planner/score');
        if (active) setScore(res.data);
      } catch (err) {
        if (active) setError(extractErrorMessage(err, 'Failed to calculate case score.'));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [refreshTick]);

  if (loading) return <LoadingSpinner label="Evaluating 100-point hackathon rubric..." fullHeight />;
  if (error || !score) {
    return <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 text-rose-700 text-sm">{error}</div>;
  }

  const chartData = score.breakdown.map((b) => ({
    name: b.label.length > 20 ? `${b.label.slice(0, 18)}…` : b.label,
    fullName: b.label,
    pct: Math.round((b.score / b.max) * 100),
    score: b.score,
    max: b.max,
  }));

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Total Score Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-navy-900 via-navy-800 to-indigo-950 text-white p-6 sm:p-8 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-lg shrink-0">
            <Trophy className="w-10 h-10 text-navy-950" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-blue-300">
              Official Case Scoring Dashboard
            </p>
            <div className="flex items-baseline gap-3 mt-1">
              <span className="font-display text-5xl font-extrabold tabular-nums">
                {score.totalScore.toFixed(1)}
              </span>
              <span className="text-xl font-bold text-slate-400">/ {score.maxScore}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <span className="px-3 py-0.5 rounded-full bg-white/15 border border-white/20 text-xs font-bold text-amber-300">
                {score.grade}
              </span>
              <span
                className={`px-3 py-0.5 rounded-full text-xs font-bold ${
                  score.isFeasibleSchedule ? 'bg-emerald-500/25 text-emerald-200' : 'bg-rose-500/30 text-rose-200'
                }`}
              >
                {score.isFeasibleSchedule ? 'Schedule Feasible' : 'Violations Present'}
              </span>
            </div>
          </div>
        </div>

        <button
          onClick={() => navigate('/planner')}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white text-navy-900 text-sm font-bold hover:bg-blue-50 transition-colors shrink-0"
        >
          Open Crisis Planner <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Zero Completion Credit Warning */}
      {score.zeroCreditWarnings?.length > 0 && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs space-y-1">
          <p className="font-bold flex items-center gap-2 text-sm">
            <AlertTriangle className="w-4 h-4" />
            Zero Completion Credit Applied to Infeasible Assignments
          </p>
          {score.zeroCreditWarnings.map((w) => (
            <p key={w.code}>
              • <strong>{w.code} ({w.title}):</strong> {w.violations.join(' | ')}
            </p>
          ))}
        </div>
      )}

      {/* Breakdown Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
        {score.breakdown.map((b, idx) => {
          const pct = Math.round((b.score / b.max) * 100);
          return (
            <div key={b.key} className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{b.label}</p>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-3xl font-extrabold text-slate-900 tabular-nums">{b.score}</span>
                <span className="text-sm font-semibold text-slate-400">/ {b.max}</span>
              </div>
              <div className="mt-3 h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, pct)}%`, backgroundColor: BAR_COLORS[idx % BAR_COLORS.length] }}
                />
              </div>
              <p className="mt-3 text-xs text-slate-500 leading-relaxed flex-1">{b.note}</p>
            </div>
          );
        })}
      </div>

      {/* Rubric Chart + Consistency Checklist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <h3 className="text-base font-bold text-slate-900 mb-1">Rubric Attainment (%)</h3>
          <p className="text-xs text-slate-500 mb-4">Percentage achieved per official scoring category</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} layout="vertical" margin={{ left: 10, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis type="category" dataKey="name" width={140} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip
                  formatter={(v, _n, item) => [`${item.payload.score} / ${item.payload.max} pts (${v}%)`, item.payload.fullName]}
                  contentStyle={{ borderRadius: '12px' }}
                />
                <Bar dataKey="pct" radius={[0, 8, 8, 0]} maxBarSize={26}>
                  {chartData.map((d, i) => (
                    <Cell key={d.name} fill={BAR_COLORS[i % BAR_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-1">
            <ShieldCheck className="w-5 h-5 text-navy-900" />
            Consistency Audit (10 pts)
          </h3>
          <p className="text-xs text-slate-500 mb-4">Automated verification of schedule, costs &amp; change log</p>
          <div className="space-y-2.5">
            {(score.breakdown.find((b) => b.key === 'consistency')?.metrics?.checks || []).map((c) => (
              <div
                key={c.label}
                className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                  c.passed ? 'bg-emerald-50/60 border-emerald-200 text-emerald-900' : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2 className={`w-4 h-4 shrink-0 ${c.passed ? 'text-emerald-600' : 'text-rose-500'}`} />
                  <span className="font-semibold">{c.label}</span>
                </div>
                <Badge variant={c.passed ? 'Resolved' : 'Critical'}>{c.weight} pts</Badge>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
