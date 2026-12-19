import React, { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  AlertTriangle,
  Wallet,
  TrendingUp,
  PiggyBank,
  Gauge,
} from 'lucide-react';
import api from '../api/client';
import StatCard from '../components/StatCard';
import Badge from '../components/Badge';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';
import { useToast } from '../components/Toast';
import { extractErrorMessage, formatDate, formatINR } from '../utils/format';

const EMPTY_FORM = {
  title: '',
  event: '',
  category: 'Equipment & AV',
  plannedAmount: '',
  actualAmount: '',
  vendor: '',
  paymentStatus: 'Pending',
  expenseDate: '2026-12-18',
  isCritical: false,
  notes: '',
};

export default function BudgetPage() {
  const { notifyDataChanged, refreshTick } = useOutletContext();
  const { showToast } = useToast();

  const [expenses, setExpenses] = useState([]);
  const [summary, setSummary] = useState(null);
  const [categories, setCategories] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [eventFilter, setEventFilter] = useState('All');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  // Delete dialog
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [expRes, evRes] = await Promise.all([
        api.get('/expenses', {
          params: {
            category: categoryFilter,
            paymentStatus: statusFilter,
            eventId: eventFilter,
            search: search.trim() || undefined,
          },
        }),
        api.get('/events'),
      ]);
      setExpenses(expRes.data.items);
      setSummary(expRes.data.summary);
      setCategories(expRes.data.categories);
      setEvents(evRes.data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load budget data.'));
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, statusFilter, eventFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshTick]);

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setEditing(item);
    setForm({
      title: item.title || '',
      event: item.event?._id || '',
      category: item.category || 'Equipment & AV',
      plannedAmount: item.plannedAmount ?? '',
      actualAmount: item.actualAmount ?? '',
      vendor: item.vendor || '',
      paymentStatus: item.paymentStatus || 'Pending',
      expenseDate: item.expenseDate || '2026-12-18',
      isCritical: Boolean(item.isCritical),
      notes: item.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      showToast('Expense title is required.', 'warning');
      return;
    }
    if (Number(form.plannedAmount) < 0 || Number(form.actualAmount) < 0) {
      showToast('Amounts cannot be negative.', 'warning');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        event: form.event || null,
        plannedAmount: Number(form.plannedAmount) || 0,
        actualAmount: Number(form.actualAmount) || 0,
      };
      if (editing) {
        await api.put(`/expenses/${editing._id}`, payload);
        showToast('Expense updated & crisis scan refreshed.');
      } else {
        await api.post('/expenses', payload);
        showToast('Expense added & budget recalculated.');
      }
      setModalOpen(false);
      await loadData();
      notifyDataChanged();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/expenses/${deleteTarget._id}`);
      showToast('Expense deleted & budget recalculated.');
      setDeleteTarget(null);
      await loadData();
      notifyDataChanged();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const isWarning = summary && summary.utilizationPct >= summary.warningThreshold && summary.utilizationPct < summary.criticalThreshold;
  const isCritical = summary && summary.utilizationPct >= summary.criticalThreshold;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Warning / Overrun Banner */}
      {summary && (isCritical || isWarning) && (
        <div
          className={`flex items-start gap-3 p-4 rounded-2xl border ${
            isCritical
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-amber-50 border-amber-200 text-amber-800'
          }`}
        >
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-bold">
              {summary.totalActual > summary.totalBudget
                ? `Budget Exceeded by ${formatINR(summary.totalActual - summary.totalBudget)}!`
                : isCritical
                ? `Critical Budget Alert: ${summary.utilizationPct.toFixed(1)}% utilized!`
                : `Budget Warning: ${summary.utilizationPct.toFixed(1)}% utilized`}
            </p>
            <p className="text-xs mt-0.5 opacity-90">
              Remaining buffer is {formatINR(summary.remainingBudget)}. Review pending non-critical expenses or visit AI Recommendations to rebalance funds.
            </p>
          </div>
        </div>
      )}

      {/* KPI Row */}
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard
            label="Festival Budget Cap"
            value={formatINR(summary.totalBudget)}
            subtext={`Planned items: ${formatINR(summary.totalPlanned)}`}
            icon={Wallet}
            accent="navy"
          />
          <StatCard
            label="Actual Expenses"
            value={formatINR(summary.totalActual)}
            subtext={
              summary.variance > 0
                ? `+${formatINR(summary.variance)} over planned items`
                : `${formatINR(Math.abs(summary.variance))} under planned items`
            }
            icon={TrendingUp}
            accent={summary.variance > 0 ? 'rose' : 'blue'}
          />
          <StatCard
            label="Remaining Budget"
            value={formatINR(summary.remainingBudget)}
            subtext={summary.overdueCount > 0 ? `${summary.overdueCount} overdue vendor payment(s)` : 'All payments tracked'}
            icon={PiggyBank}
            accent={summary.remainingBudget < 0 ? 'rose' : isWarning ? 'amber' : 'emerald'}
          />
          <StatCard
            label="Utilization"
            value={`${summary.utilizationPct.toFixed(1)}%`}
            subtext={`Warn ${summary.warningThreshold}% · Crit ${summary.criticalThreshold}%`}
            icon={Gauge}
            accent={isCritical ? 'rose' : isWarning ? 'amber' : 'emerald'}
            progress={summary.utilizationPct}
            progressColor={isCritical ? 'bg-rose-500' : isWarning ? 'bg-amber-500' : 'bg-emerald-500'}
          />
        </div>
      )}

      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search expenses or vendors..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-navy-700/20 focus:border-navy-700"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="All">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select
            value={eventFilter}
            onChange={(e) => setEventFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white max-w-[200px]"
          >
            <option value="All">All Events</option>
            <option value="general">General Overhead</option>
            {events.map((ev) => (
              <option key={ev._id} value={ev._id}>{ev.code} · {ev.title}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="All">All Statuses</option>
            <option value="Paid">Paid</option>
            <option value="Approved">Approved</option>
            <option value="Pending">Pending</option>
            <option value="Overdue">Overdue</option>
          </select>
        </div>

        <button
          onClick={openAdd}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-navy-900 text-white text-sm font-semibold hover:bg-navy-800 transition-colors shadow-xs shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add Expense
        </button>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl p-4 text-sm">{error}</div>
      )}

      {/* Expenses Table */}
      {loading ? (
        <LoadingSpinner label="Loading expense ledger..." />
      ) : expenses.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="No expenses found"
          description="Try adjusting your filters or record a new festival expense."
          action={
            <button onClick={openAdd} className="px-4 py-2 rounded-xl bg-navy-900 text-white text-sm font-semibold">
              Add First Expense
            </button>
          }
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3.5">Expense & Vendor</th>
                  <th className="px-4 py-3.5">Event</th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5 text-right">Planned</th>
                  <th className="px-4 py-3.5 text-right">Actual</th>
                  <th className="px-4 py-3.5 text-right">Variance</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {expenses.map((item) => {
                  const variance = item.actualAmount - item.plannedAmount;
                  const isOver = variance > 0;
                  return (
                    <tr key={item._id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">{item.title}</span>
                          {item.isCritical && (
                            <span className="px-1.5 py-0.5 rounded bg-navy-900 text-white text-[10px] font-bold">
                              CORE
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {item.vendor || 'No vendor'} · {formatDate(item.expenseDate)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        {item.event ? (
                          <div>
                            <span className="text-xs font-bold text-slate-800">{item.event.code}</span>
                            <p className="text-xs text-slate-500 truncate max-w-[160px]">{item.event.title}</p>
                          </div>
                        ) : (
                          <span className="text-xs font-medium text-slate-400">General Ops</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant="neutral">{item.category}</Badge>
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-slate-600">
                        {formatINR(item.plannedAmount)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums font-bold text-slate-900">
                        {formatINR(item.actualAmount)}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums font-semibold">
                        <span className={isOver ? 'text-rose-600' : variance < 0 ? 'text-emerald-600' : 'text-slate-400'}>
                          {isOver ? '+' : ''}
                          {formatINR(variance)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant={item.paymentStatus} dot>
                          {item.paymentStatus}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => openEdit(item)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-navy-900 hover:bg-slate-100 transition-colors"
                            title="Edit expense"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setDeleteTarget(item)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            title="Delete expense"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Expense' : 'Record New Expense'}
        subtitle="Changes automatically recalculate remaining budget and trigger crisis detection."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Expense Title *</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g., Stage Sound Upgrade"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-navy-700/20 focus:border-navy-700"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Assign to Event</label>
              <select
                value={form.event}
                onChange={(e) => setForm({ ...form, event: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="">General Festival Overhead</option>
                {events.map((ev) => (
                  <option key={ev._id} value={ev._id}>
                    {ev.code} – {ev.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Planned Amount (₹) *</label>
              <input
                type="number"
                min="0"
                step="1"
                value={form.plannedAmount}
                onChange={(e) => setForm({ ...form, plannedAmount: e.target.value })}
                placeholder="0"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Actual Amount (₹) *</label>
              <input
                type="number"
                min="0"
                step="1"
                value={form.actualAmount}
                onChange={(e) => setForm({ ...form, actualAmount: e.target.value })}
                placeholder="0"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Vendor Name</label>
              <input
                type="text"
                value={form.vendor}
                onChange={(e) => setForm({ ...form, vendor: e.target.value })}
                placeholder="e.g., SonicWave Pro"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Status</label>
              <select
                value={form.paymentStatus}
                onChange={(e) => setForm({ ...form, paymentStatus: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="Pending">Pending</option>
                <option value="Approved">Approved</option>
                <option value="Paid">Paid</option>
                <option value="Overdue">Overdue</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Expense Date *</label>
              <input
                type="date"
                value={form.expenseDate}
                onChange={(e) => setForm({ ...form, expenseDate: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                required
              />
            </div>

            <div className="flex items-center gap-2 pt-6">
              <input
                id="isCritical"
                type="checkbox"
                checked={form.isCritical}
                onChange={(e) => setForm({ ...form, isCritical: e.target.checked })}
                className="w-4 h-4 rounded border-slate-300 text-navy-900"
              />
              <label htmlFor="isCritical" className="text-xs font-semibold text-slate-700">
                Mark as critical / non-cuttable expense
              </label>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Optional invoice notes or justification..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-navy-900 text-white text-sm font-semibold hover:bg-navy-800 disabled:opacity-60"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Expense'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Expense"
        message={`Delete "${deleteTarget?.title}" (${formatINR(deleteTarget?.actualAmount)})? Remaining budget and alerts will update immediately.`}
      />
    </div>
  );
}
