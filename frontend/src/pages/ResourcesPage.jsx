import React, { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Boxes,
  AlertTriangle,
  Wrench,
  CheckCircle2,
  MapPin,
} from 'lucide-react';
import api from '../api/client';
import StatCard from '../components/StatCard';
import Badge from '../components/Badge';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';
import { useToast } from '../components/Toast';
import { extractErrorMessage, formatINR } from '../utils/format';

const EMPTY_FORM = {
  code: '',
  name: '',
  category: 'Audio/Visual',
  totalQuantity: 1,
  unit: 'units',
  costPerUnit: 0,
  condition: 'Good',
  location: 'Central Store Room',
  notes: '',
};

export default function ResourcesPage() {
  const { notifyDataChanged, refreshTick } = useOutletContext();
  const { showToast } = useToast();

  const [resources, setResources] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [condFilter, setCondFilter] = useState('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/resources', {
        params: {
          category: catFilter,
          condition: condFilter,
          search: search.trim() || undefined,
        },
      });
      setResources(res.data.items);
      setCategories(res.data.categories);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load resources.'));
    } finally {
      setLoading(false);
    }
  }, [catFilter, condFilter, search]);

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
      code: item.code || '',
      name: item.name || '',
      category: item.category || 'Audio/Visual',
      totalQuantity: item.totalQuantity ?? 1,
      unit: item.unit || 'units',
      costPerUnit: item.costPerUnit ?? 0,
      condition: item.condition || 'Good',
      location: item.location || 'Central Store Room',
      notes: item.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      showToast('Resource name is required.', 'warning');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        totalQuantity: Number(form.totalQuantity) || 0,
        costPerUnit: Number(form.costPerUnit) || 0,
      };
      if (editing) {
        await api.put(`/resources/${editing._id}`, payload);
        showToast('Resource updated & double bookings re-checked.');
      } else {
        await api.post('/resources', payload);
        showToast('Resource added to inventory.');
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
      await api.delete(`/resources/${deleteTarget._id}`);
      showToast('Resource removed from inventory.');
      setDeleteTarget(null);
      await loadData();
      notifyDataChanged();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const doubleBookedCount = resources.filter((r) => r.usage?.hasDoubleBooking).length;
  const maintenanceCount = resources.filter((r) => r.condition === 'Maintenance').length;
  const healthyCount = resources.filter((r) => !r.usage?.hasDoubleBooking && r.condition !== 'Maintenance').length;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard label="Total Inventory Types" value={resources.length} subtext="Shared festival assets" icon={Boxes} accent="navy" />
        <StatCard label="Healthy Stock" value={healthyCount} subtext="Zero overlap conflicts" icon={CheckCircle2} accent="emerald" />
        <StatCard
          label="Double Bookings"
          value={doubleBookedCount}
          subtext="Peak demand exceeds stock"
          icon={AlertTriangle}
          accent={doubleBookedCount > 0 ? 'rose' : 'emerald'}
        />
        <StatCard
          label="Under Maintenance"
          value={maintenanceCount}
          subtext="Needs servicing or backup"
          icon={Wrench}
          accent={maintenanceCount > 0 ? 'amber' : 'emerald'}
        />
      </div>

      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search resources or storage..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="All">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select
            value={condFilter}
            onChange={(e) => setCondFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="All">All Conditions</option>
            <option value="Excellent">Excellent</option>
            <option value="Good">Good</option>
            <option value="Maintenance">Maintenance</option>
          </select>
        </div>

        <button
          onClick={openAdd}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-navy-900 text-white text-sm font-semibold hover:bg-navy-800"
        >
          <Plus className="w-4 h-4" />
          Add Resource
        </button>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl p-4 text-sm">{error}</div>
      )}

      {loading ? (
        <LoadingSpinner label="Scanning inventory allocations..." />
      ) : resources.length === 0 ? (
        <EmptyState icon={Boxes} title="No resources found" description="Add festival equipment to track allocations." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {resources.map((res) => {
            const u = res.usage || {};
            const isDouble = Boolean(u.hasDoubleBooking);
            const isMaintConflict = Boolean(u.hasMaintenanceConflict);

            return (
              <div
                key={res._id}
                className={`bg-white rounded-2xl border p-5 shadow-xs flex flex-col transition-all ${
                  isDouble
                    ? 'border-rose-300 ring-1 ring-rose-100'
                    : isMaintConflict
                    ? 'border-amber-300 ring-1 ring-amber-100'
                    : 'border-slate-200/80 hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-extrabold text-navy-900 bg-slate-100 px-2 py-0.5 rounded-md">
                      {res.code}
                    </span>
                    <Badge variant={res.condition} dot>
                      {res.condition}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEdit(res)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-navy-900 hover:bg-slate-100"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setDeleteTarget(res)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <h3 className="mt-3 text-base font-bold text-slate-900">{res.name}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {res.category} · Est. value {formatINR(res.costPerUnit)}/{res.unit}
                </p>
                <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  {res.location}
                </p>

                {/* Peak Concurrent Usage */}
                <div className="mt-4 pt-3 border-t border-slate-100">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-slate-500 font-medium">Peak Concurrent Demand</span>
                    <span
                      className={`font-bold tabular-nums ${
                        isDouble ? 'text-rose-600' : u.peakUtilizationPct >= 85 ? 'text-amber-600' : 'text-slate-900'
                      }`}
                    >
                      {u.peakConcurrent || 0} / {res.totalQuantity} {res.unit}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isDouble ? 'bg-rose-500' : u.peakUtilizationPct >= 85 ? 'bg-amber-500' : 'bg-navy-800'
                      }`}
                      style={{ width: `${Math.min(100, u.peakUtilizationPct || 0)}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    Used by <strong>{u.totalEventsUsing || 0}</strong> event(s) ·{' '}
                    <strong>{u.availableAtPeak ?? res.totalQuantity}</strong> {res.unit} spare at peak
                  </p>
                </div>

                {/* Double booking alert */}
                {isDouble && (
                  <div className="mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 space-y-1">
                    <p className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Double-Booked! Short by {u.shortage} {res.unit}
                    </p>
                    <p className="text-[11px]">
                      Peak overlap on {u.peakDate} at {u.peakWindow}:{' '}
                      {u.peakEvents?.map((pe) => `${pe.code} (${pe.quantity})`).join(', ')}
                    </p>
                  </div>
                )}

                {!isDouble && isMaintConflict && (
                  <div className="mt-3 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-1.5">
                    <Wrench className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>Under maintenance while allocated to upcoming event(s).</span>
                  </div>
                )}

                {/* Event allocations pills */}
                {u.allocations?.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {u.allocations.slice(0, 5).map((al, i) => (
                      <span
                        key={i}
                        className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium"
                        title={`${al.eventTitle} on ${al.date} (${al.startTime}-${al.endTime})`}
                      >
                        {al.eventCode}: {al.quantity}
                      </span>
                    ))}
                    {u.allocations.length > 5 && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[11px]">
                        +{u.allocations.length - 5} more
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Resource: ${editing.name}` : 'Add New Resource'}
        subtitle="Quantities and condition changes trigger instant double-booking checks."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Resource Name *</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Code</label>
              <input
                type="text"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                placeholder="Auto e.g. RES-11"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm uppercase"
              />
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Condition</label>
              <select
                value={form.condition}
                onChange={(e) => setForm({ ...form, condition: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="Excellent">Excellent</option>
                <option value="Good">Good</option>
                <option value="Maintenance">Maintenance</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Total Quantity *</label>
              <input
                type="number"
                min="0"
                value={form.totalQuantity}
                onChange={(e) => setForm({ ...form, totalQuantity: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Unit</label>
              <input
                type="text"
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
                placeholder="units, sets, kits..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Est. Cost / Unit (₹)</label>
              <input
                type="number"
                min="0"
                value={form.costPerUnit}
                onChange={(e) => setForm({ ...form, costPerUnit: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Storage Location</label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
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
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Resource'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Resource"
        message={`Delete "${deleteTarget?.name}"? It will also be removed from event resource allocations.`}
      />
    </div>
  );
}
