import React, { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  Sparkles,
  Cpu,
  CheckCircle2,
  XCircle,
  ThumbsUp,
  Trash2,
  Loader2,
  Zap,
  Info,
} from 'lucide-react';
import api from '../api/client';
import Badge from '../components/Badge';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';
import { useToast } from '../components/Toast';
import { extractErrorMessage } from '../utils/format';

export default function RecommendationsPage() {
  const { notifyDataChanged, refreshTick } = useOutletContext();
  const { showToast } = useToast();

  const [items, setItems] = useState([]);
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [modelName, setModelName] = useState('gemini-2.5-flash');
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState('');
  const [error, setError] = useState('');

  const [statusFilter, setStatusFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/recommendations', {
        params: {
          status: statusFilter,
          category: categoryFilter,
        },
      });
      setItems(res.data.items);
      setGeminiConfigured(res.data.geminiConfigured);
      setModelName(res.data.model);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load recommendations.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, categoryFilter]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshTick]);

  const handleGenerate = async (mode = 'auto') => {
    setGenerating(true);
    setFallbackNotice('');
    try {
      const res = await api.post('/recommendations/generate', { mode });
      if (res.data.fallbackReason) {
        setFallbackNotice(res.data.fallbackReason);
      }
      showToast(`Generated ${res.data.generatedCount} recommendations using ${res.data.engine}.`);
      await loadData();
      notifyDataChanged();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleStatus = async (rec, nextStatus) => {
    try {
      await api.patch(`/recommendations/${rec._id}/status`, { status: nextStatus });
      showToast(`Marked recommendation as ${nextStatus}.`);
      await loadData();
      notifyDataChanged();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const handleDelete = async (rec) => {
    try {
      await api.delete(`/recommendations/${rec._id}`);
      showToast('Recommendation deleted.');
      await loadData();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const categories = [
    'All',
    'Budget Redistribution',
    'Expense Reduction',
    'Volunteer Reallocation',
    'Resource Optimization',
    'Schedule Adjustment',
    'General Strategy',
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* AI Engine Hero Card */}
      <div className="rounded-2xl bg-gradient-to-r from-navy-900 via-indigo-950 to-navy-800 text-white p-6 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                geminiConfigured
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                  : 'bg-amber-500/20 border-amber-400/40 text-amber-200'
              }`}
            >
              {geminiConfigured ? <Sparkles className="w-3.5 h-3.5" /> : <Cpu className="w-3.5 h-3.5" />}
              {geminiConfigured ? `Gemini AI Ready (${modelName})` : 'Rule Engine Mode (No Gemini Key Detected)'}
            </span>
          </div>
          <h2 className="font-display text-2xl font-extrabold">Intelligent Crisis Resolution Advisor</h2>
          <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">
            Analyzes live budget overruns, volunteer overlaps, double-booked equipment, and non-critical expenses to produce concrete, step-by-step mitigation plans.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5 shrink-0">
          <button
            onClick={() => handleGenerate('auto')}
            disabled={generating}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-navy-900 text-sm font-bold hover:bg-blue-50 disabled:opacity-60 transition-colors shadow-md"
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-indigo-600" />}
            {generating ? 'Analyzing...' : geminiConfigured ? 'Generate with Gemini AI' : 'Generate Recommendations'}
          </button>
          <button
            onClick={() => handleGenerate('rule')}
            disabled={generating}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-sm font-semibold disabled:opacity-60 transition-colors"
          >
            <Zap className="w-4 h-4 text-amber-300" />
            Run Rule Engine
          </button>
        </div>
      </div>

      {fallbackNotice && (
        <div className="flex items-start gap-2.5 p-4 rounded-2xl bg-sky-50 border border-sky-200 text-sky-800 text-xs font-medium">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{fallbackNotice}</span>
        </div>
      )}

      {!geminiConfigured && (
        <div className="flex items-start gap-2.5 p-4 rounded-2xl bg-slate-100 border border-slate-200 text-slate-600 text-xs">
          <Cpu className="w-4 h-4 shrink-0 mt-0.5 text-slate-500" />
          <span>
            Want live LLM analysis? Add your key to <code className="px-1.5 py-0.5 bg-white rounded border border-slate-200">backend/.env</code> as{' '}
            <code className="px-1.5 py-0.5 bg-white rounded border border-slate-200">GEMINI_API_KEY=your_key</code> and restart the server. Without it, FestGuard uses its deterministic data-driven Rule Engine seamlessly.
          </span>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {['All', 'New', 'Accepted', 'Implemented', 'Dismissed'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                statusFilter === st ? 'bg-navy-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
        >
          {categories.map((c) => (
            <option key={c} value={c}>{c === 'All' ? 'All Categories' : c}</option>
          ))}
        </select>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl p-4 text-sm">{error}</div>
      )}

      {loading ? (
        <LoadingSpinner label="Loading mitigation recommendations..." />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No recommendations in this view"
          description="Click Generate Recommendations above to analyze the latest festival state."
          action={
            <button
              onClick={() => handleGenerate('auto')}
              className="px-4 py-2 rounded-xl bg-navy-900 text-white text-sm font-semibold"
            >
              Generate Now
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {items.map((rec) => (
            <div
              key={rec._id}
              className={`bg-white rounded-2xl border p-5 shadow-xs flex flex-col transition-all hover:shadow-md ${
                rec.status === 'Dismissed' ? 'opacity-65 border-slate-200' : 'border-slate-200/80'
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant={rec.priority} dot>
                    {rec.priority}
                  </Badge>
                  <Badge variant={rec.source}>{rec.source}</Badge>
                  <Badge variant={rec.status}>{rec.status}</Badge>
                </div>
                <button
                  onClick={() => handleDelete(rec)}
                  className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                  title="Delete recommendation"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                {rec.category}
              </span>
              <h3 className="text-base font-bold text-slate-900 mt-1">{rec.title}</h3>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">{rec.description}</p>

              {rec.actionSteps?.length > 0 && (
                <ul className="mt-3.5 space-y-1.5 bg-slate-50 rounded-xl p-3.5 border border-slate-100">
                  {rec.actionSteps.map((step, i) => (
                    <li key={i} className="text-xs text-slate-700 flex items-start gap-2">
                      <span className="w-4 h-4 rounded-full bg-navy-900 text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                        {i + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              )}

              {rec.estimatedImpact && (
                <p className="mt-3 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/70 rounded-lg px-3 py-2">
                  Expected Impact: {rec.estimatedImpact}
                </p>
              )}

              <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2 mt-auto">
                {rec.status !== 'Accepted' && rec.status !== 'Implemented' && (
                  <button
                    onClick={() => handleStatus(rec, 'Accepted')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-50 text-sky-700 border border-sky-200 text-xs font-semibold hover:bg-sky-100"
                  >
                    <ThumbsUp className="w-3.5 h-3.5" /> Accept
                  </button>
                )}
                {rec.status !== 'Implemented' && (
                  <button
                    onClick={() => handleStatus(rec, 'Implemented')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Mark Implemented
                  </button>
                )}
                {rec.status !== 'Dismissed' && (
                  <button
                    onClick={() => handleStatus(rec, 'Dismissed')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-50"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Dismiss
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
