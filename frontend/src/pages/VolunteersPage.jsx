import React, { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Users,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Phone,
  Mail,
} from 'lucide-react';
import api from '../api/client';
import StatCard from '../components/StatCard';
import Badge from '../components/Badge';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';
import { useToast } from '../components/Toast';
import { extractErrorMessage } from '../utils/format';

const EMPTY_FORM = {
  code: '',
  name: '',
  email: '',
  phone: '',
  department: '',
  role: '',
  skills: '',
  availability: 'Available',
  maxHours: 12,
  shiftStart: '08:00',
  shiftEnd: '22:00',
  notes: '',
};

export default function VolunteersPage() {
  const { notifyDataChanged, refreshTick } = useOutletContext();
  const { showToast } = useToast();

  const [volunteers, setVolunteers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [availFilter, setAvailFilter] = useState('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/volunteers', {
        params: {
          availability: availFilter,
          search: search.trim() || undefined,
        },
      });
      setVolunteers(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load volunteers.'));
    } finally {
      setLoading(false);
    }
  }, [availFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshTick]);

  const openAdd = () => {
    setEditing(null);
    setFormError('');
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (vol) => {
    setEditing(vol);
    setFormError('');
    setForm({
      code: vol.code || '',
      name: vol.name || '',
      email: vol.email || '',
      phone: vol.phone || '',
      department: vol.department || '',
      role: vol.role || '',
      skills: Array.isArray(vol.skills) ? vol.skills.join(', ') : '',
      availability: vol.availability || 'Available',
      maxHours: vol.maxHours ?? 12,
      shiftStart: vol.shiftStart || '08:00',
      shiftEnd: vol.shiftEnd || '22:00',
      notes: vol.notes || '',
    });
    setModalOpen(true);
  };

  const handleQuickAvailability = async (vol, nextStatus) => {
    try {
      await api.put(`/volunteers/${vol._id}`, { availability: nextStatus });
      showToast(`${vol.name} marked as ${nextStatus}.`);
      await loadData();
      notifyDataChanged();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.name.trim() || !form.email.trim() || !form.department.trim() || !form.role.trim()) {
      const msg = 'Name, email, department, and role are required.';
      setFormError(msg);
      showToast(msg, 'warning');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        code: form.code?.trim() ? form.code.trim().toUpperCase() : undefined,
        email: form.email.trim().toLowerCase(),
        maxHours: Number(form.maxHours) || 12,
      };
      if (editing) {
        await api.put(`/volunteers/${editing._id}`, payload);
        showToast('Volunteer updated & conflicts rescanned.');
      } else {
        await api.post('/volunteers', payload);
        showToast('Volunteer added to MongoDB.');
      }
      setModalOpen(false);
      await loadData();
      notifyDataChanged();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to save volunteer.');
      setFormError(msg);
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/volunteers/${deleteTarget._id}`);
      showToast(`${deleteTarget.name} removed from roster.`);
      setDeleteTarget(null);
      await loadData();
      notifyDataChanged();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const availableCount = volunteers.filter((v) => v.availability === 'Available').length;
  const conflictCount = volunteers.filter(
    (v) => v.workload?.conflicts?.length > 0 || v.workload?.unavailableAssigned
  ).length;
  const overloadedCount = volunteers.filter((v) => v.workload?.overloaded).length;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard label="Total Volunteers" value={volunteers.length} subtext="Core fest crew" icon={Users} accent="navy" />
        <StatCard label="Available Now" value={availableCount} subtext="Ready for assignment" icon={CheckCircle2} accent="emerald" />
        <StatCard
          label="Allocation Conflicts"
          value={conflictCount}
          subtext="Double-booked or unavailable"
          icon={AlertTriangle}
          accent={conflictCount > 0 ? 'rose' : 'emerald'}
        />
        <StatCard
          label="Overloaded Staff"
          value={overloadedCount}
          subtext="Exceeding max duty hours"
          icon={Clock}
          accent={overloadedCount > 0 ? 'amber' : 'emerald'}
        />
      </div>

      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, role, dept..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-navy-700/20"
            />
          </div>
          <select
            value={availFilter}
            onChange={(e) => setAvailFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="All">All Availability</option>
            <option value="Available">Available</option>
            <option value="Busy">Busy</option>
            <option value="Unavailable">Unavailable</option>
          </select>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-navy-900 text-white text-sm font-semibold hover:bg-navy-800 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add Volunteer
        </button>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl p-4 text-sm">{error}</div>
      )}

      {loading ? (
        <LoadingSpinner label="Loading volunteer roster..." />
      ) : volunteers.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No volunteers found"
          description="Add volunteers to start staffing your festival events."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {volunteers.map((vol) => {
            const w = vol.workload || {};
            const hasConflict = (w.conflicts?.length || 0) > 0 || w.unavailableAssigned;
            const initials = vol.name
              .split(/\s+/)
              .slice(0, 2)
              .map((p) => p[0])
              .join('')
              .toUpperCase();

            return (
              <div
                key={vol._id}
                className={`bg-white rounded-2xl border p-5 shadow-xs transition-all ${
                  hasConflict ? 'border-rose-300 ring-1 ring-rose-100' : 'border-slate-200/80 hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-navy-900 text-white font-bold text-sm flex items-center justify-center shrink-0">
                      {initials}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-slate-900 truncate">{vol.name}</h3>
                        <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                          {vol.code}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 truncate">
                        {vol.role} · {vol.department}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => openEdit(vol)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-navy-900 hover:bg-slate-100"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setDeleteTarget(vol)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Contact + Quick Availability */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <Mail className="w-3.5 h-3.5" /> {vol.email}
                    </span>
                    {vol.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5" /> {vol.phone}
                      </span>
                    )}
                  </div>
                  <select
                    value={vol.availability}
                    onChange={(e) => handleQuickAvailability(vol, e.target.value)}
                    className="px-2.5 py-1 rounded-full text-xs font-semibold border border-slate-200 bg-slate-50 focus:outline-none"
                  >
                    <option value="Available">Available</option>
                    <option value="Busy">Busy</option>
                    <option value="Unavailable">Unavailable</option>
                  </select>
                </div>

                {/* Skills */}
                {vol.skills?.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {vol.skills.map((s) => (
                      <span key={s} className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-medium">
                        {s}
                      </span>
                    ))}
                  </div>
                )}

                {/* Workload Bar */}
                <div className="mt-4 pt-3 border-t border-slate-100">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-slate-500">
                      Workload ({w.assignedCount || 0} events)
                    </span>
                    <span
                      className={`font-bold tabular-nums ${
                        w.overloaded ? 'text-rose-600' : w.utilizationPct >= 80 ? 'text-amber-600' : 'text-slate-800'
                      }`}
                    >
                      {w.totalHours || 0}h / {vol.maxHours}h ({w.utilizationPct || 0}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        w.overloaded ? 'bg-rose-500' : w.utilizationPct >= 80 ? 'bg-amber-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min(100, w.utilizationPct || 0)}%` }}
                    />
                  </div>
                </div>

                {/* Assigned Events Chips */}
                {w.assignedEvents?.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {w.assignedEvents.map((ae) => (
                      <span
                        key={ae._id}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-50 text-blue-800 text-[11px] font-semibold"
                        title={`${ae.title} · ${ae.date} ${ae.startTime}-${ae.endTime}`}
                      >
                        {ae.code} · {ae.date.slice(5)} {ae.startTime}
                      </span>
                    ))}
                  </div>
                )}

                {/* Conflicts Callout */}
                {hasConflict && (
                  <div className="mt-3 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 space-y-1">
                    {w.conflicts?.map((c, idx) => (
                      <div key={idx} className="flex items-start gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>
                          <strong>Overlap:</strong> {c.eventA.code} &amp; {c.eventB.code} on {c.date} ({c.window})
                        </span>
                      </div>
                    ))}
                    {w.unavailableAssigned && (
                      <div className="flex items-start gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>Marked <strong>Unavailable</strong> while still assigned to upcoming events.</span>
                      </div>
                    )}
                  </div>
                )}

                {w.overloaded && !hasConflict && (
                  <div className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                    <Clock className="w-3.5 h-3.5" />
                    Exceeds max workload cap of {vol.maxHours}h.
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
        title={editing ? `Edit Volunteer: ${editing.name}` : 'Add New Volunteer'}
        subtitle="Conflicts and workloads update automatically after saving."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Volunteer Code</label>
              <input
                type="text"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                placeholder="Auto e.g. VOL-11"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email *</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 98201 00000"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Department *</label>
              <input
                type="text"
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                placeholder="e.g., Computer Science"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Responsibility / Role *</label>
              <input
                type="text"
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                placeholder="e.g., Stage Director"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Availability</label>
              <select
                value={form.availability}
                onChange={(e) => setForm({ ...form, availability: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="Available">Available</option>
                <option value="Busy">Busy</option>
                <option value="Unavailable">Unavailable</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Max Duty Hours</label>
              <input
                type="number"
                min="1"
                max="48"
                value={form.maxHours}
                onChange={(e) => setForm({ ...form, maxHours: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Shift Start</label>
              <input
                type="time"
                value={form.shiftStart || '08:00'}
                onChange={(e) => setForm({ ...form, shiftStart: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Shift End</label>
              <input
                type="time"
                value={form.shiftEnd || '22:00'}
                onChange={(e) => setForm({ ...form, shiftEnd: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Skills (comma-separated)</label>
              <input
                type="text"
                value={form.skills}
                onChange={(e) => setForm({ ...form, skills: e.target.value })}
                placeholder="AV Setup, Stage Management, First Aid"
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

          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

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
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Volunteer'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Remove Volunteer"
        message={`Remove ${deleteTarget?.name}? They will also be unassigned from all linked events.`}
        confirmLabel="Remove"
      />
    </div>
  );
}
