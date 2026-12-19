import React, { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Save, ShieldCheck, Loader2 } from 'lucide-react';
import api from '../api/client';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { extractErrorMessage } from '../utils/format';

export default function SettingsPage() {
  const { notifyDataChanged } = useOutletContext();
  const { showToast } = useToast();

  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await api.get('/settings');
        if (active) setForm(res.data);
      } catch (err) {
        showToast(extractErrorMessage(err), 'error');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [showToast]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (Number(form.lowBudgetWarningPct) >= Number(form.lowBudgetCriticalPct)) {
      showToast('Warning threshold must be lower than Critical threshold.', 'warning');
      return;
    }
    setSaving(true);
    try {
      const res = await api.put('/settings', {
        name: form.name,
        edition: form.edition,
        totalBudget: Number(form.totalBudget),
        lowBudgetWarningPct: Number(form.lowBudgetWarningPct),
        lowBudgetCriticalPct: Number(form.lowBudgetCriticalPct),
        maxVolunteerHoursPerDay: Number(form.maxVolunteerHoursPerDay),
        maxEventsPerVolunteer: Number(form.maxEventsPerVolunteer),
        startDate: form.startDate,
        endDate: form.endDate,
      });
      setForm(res.data);
      showToast('Festival settings saved & crisis engine rescanned.');
      notifyDataChanged();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !form) return <LoadingSpinner label="Loading festival configuration..." fullHeight />;

  return (
    <div className="max-w-3xl space-y-6 animate-fade-in">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs">
        <div className="flex items-center gap-3 pb-4 border-b border-slate-200">
          <div className="w-10 h-10 rounded-xl bg-navy-900 text-white flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">Festival Configuration & Thresholds</h2>
            <p className="text-xs text-slate-500">
              Adjusting these values dynamically updates all dashboard metrics and crisis rules.
            </p>
          </div>
        </div>

        <form onSubmit={handleSave} className="mt-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Festival Name</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Edition / Subtitle</label>
              <input
                type="text"
                value={form.edition}
                onChange={(e) => setForm({ ...form, edition: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Total Budget Ceiling (₹)</label>
              <input
                type="number"
                min="1"
                value={form.totalBudget}
                onChange={(e) => setForm({ ...form, totalBudget: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-bold tabular-nums"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Start Date</label>
                <input
                  type="date"
                  value={form.startDate}
                  onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">End Date</label>
                <input
                  type="date"
                  value={form.endDate}
                  onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Low Budget Warning Threshold (%)
              </label>
              <input
                type="number"
                min="10"
                max="99"
                value={form.lowBudgetWarningPct}
                onChange={(e) => setForm({ ...form, lowBudgetWarningPct: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Low Budget Critical Threshold (%)
              </label>
              <input
                type="number"
                min="10"
                max="100"
                value={form.lowBudgetCriticalPct}
                onChange={(e) => setForm({ ...form, lowBudgetCriticalPct: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Max Volunteer Hours / Day</label>
              <input
                type="number"
                min="1"
                max="24"
                value={form.maxVolunteerHoursPerDay}
                onChange={(e) => setForm({ ...form, maxVolunteerHoursPerDay: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Max Events / Volunteer</label>
              <input
                type="number"
                min="1"
                max="20"
                value={form.maxEventsPerVolunteer}
                onChange={(e) => setForm({ ...form, maxEventsPerVolunteer: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-navy-900 text-white text-sm font-bold hover:bg-navy-800 disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {saving ? 'Saving...' : 'Save Configuration'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
