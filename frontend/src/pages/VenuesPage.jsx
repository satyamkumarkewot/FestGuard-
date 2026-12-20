import React, { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  Lock,
  Plus,
  Search,
  Pencil,
  Trash2,
  Users,
  MapPin,
  AlertTriangle,
  Unlock,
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
  capacity: 150,
  type: 'Hall',
  status: 'Available',
  hourlyOperatingCost: 2500,
  facilities: '',
  location: 'Main Campus',
  notes: '',
};

export default function VenuesPage() {
  const { notifyDataChanged, refreshTick } = useOutletContext();
  const { showToast } = useToast();

  const [venues, setVenues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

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
      const res = await api.get('/venues', {
        params: {
          status: statusFilter,
          search: search.trim() || undefined,
        },
      });
      setVenues(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load venues.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshTick]);

  const openAdd = () => {
    setEditing(null);
    setFormError('');
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (v) => {
    setEditing(v);
    setFormError('');
    setForm({
      code: v.code || '',
      name: v.name || '',
      capacity: v.capacity ?? 100,
      type: v.type || 'Hall',
      status: v.status || 'Available',
      hourlyOperatingCost: v.hourlyOperatingCost ?? 2000,
      facilities: Array.isArray(v.facilities) ? v.facilities.join(', ') : '',
      location: v.location || 'Main Campus',
      notes: v.notes || '',
    });
    setModalOpen(true);
  };

  const handleToggleStatus = async (v) => {
    const next = v.status === 'Available' ? 'Closed' : 'Available';
    try {
      await api.patch(`/venues/${v._id}/status`, {
        status: next,
        closedReason: next === 'Closed' ? 'Closed manually from Venue Management.' : '',
      });
      showToast(`${v.name} marked as ${next}.`, next === 'Closed' ? 'warning' : 'success');
      await loadData();
      notifyDataChanged();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.name.trim() || Number(form.capacity) < 1) {
      const msg = 'Valid venue name and positive capacity are required.';
      setFormError(msg);
      showToast(msg, 'warning');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        code: form.code?.trim() ? form.code.trim().toUpperCase() : undefined,
        capacity: Number(form.capacity),
        hourlyOperatingCost: Number(form.hourlyOperatingCost) || 0,
      };
      if (editing) {
        await api.put(`/venues/${editing._id}`, payload);
        showToast('Venue updated & constraints rescanned.');
      } else {
        await api.post('/venues', payload);
        showToast('Venue added to MongoDB.');
      }
      setModalOpen(false);
      await loadData();
      notifyDataChanged();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to save venue.');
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
      await api.delete(`/venues/${deleteTarget._id}`);
      showToast(`Venue ${deleteTarget.name} removed.`);
      setDeleteTarget(null);
      await loadData();
      notifyDataChanged();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const availableCount = venues.filter((v) => v.status === 'Available').length;
  const closedCount = venues.filter((v) => v.status === 'Closed').length;
  const totalCapacity = venues.filter((v) => v.status === 'Available').reduce((s, v) => s + (v.capacity || 0), 0);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard label="Total Venues" value={venues.length} subtext="Campus festival spaces" icon={Building2} accent="navy" />
        <StatCard label="Available Venues" value={availableCount} subtext="Open for scheduling" icon={CheckCircle2} accent="emerald" />
        <StatCard
          label="Closed Venues"
          value={closedCount}
          subtext="Unavailable / under maintenance"
          icon={Lock}
          accent={closedCount > 0 ? 'rose' : 'emerald'}
        />
        <StatCard
          label="Open Capacity"
          value={totalCapacity.toLocaleString('en-IN')}
          subtext="Combined simultaneous seats"
          icon={Users}
          accent="blue"
        />
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search venues or location..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="All">All Statuses</option>
            <option value="Available">Available</option>
            <option value="Closed">Closed</option>
          </select>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-navy-900 text-white text-sm font-semibold hover:bg-navy-800"
        >
          <Plus className="w-4 h-4" />
          Add Venue
        </button>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl p-4 text-sm">{error}</div>
      )}

      {loading ? (
        <LoadingSpinner label="Loading campus venues..." />
      ) : venues.length === 0 ? (
        <EmptyState icon={Building2} title="No venues found" description="Add venues to enable capacity validation and rescheduling." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {venues.map((v) => {
            const isClosed = v.status === 'Closed';
            return (
              <div
                key={v._id}
                className={`bg-white rounded-2xl border p-5 shadow-xs flex flex-col transition-all ${
                  isClosed
                    ? 'border-rose-300 bg-rose-50/20'
                    : v.capacityExceeded
                    ? 'border-amber-300 ring-1 ring-amber-100'
                    : 'border-slate-200/80 hover:border-slate-300 hover:shadow-md'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-extrabold text-navy-900 bg-slate-100 px-2 py-0.5 rounded-md">
                      {v.code}
                    </span>
                    <Badge variant={v.status} dot>
                      {v.status}
                    </Badge>
                    <Badge variant="neutral">{v.type}</Badge>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEdit(v)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-navy-900 hover:bg-slate-100"
                      title="Edit venue"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setDeleteTarget(v)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      title="Delete venue"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <h3 className="mt-3 text-base font-bold text-slate-900">{v.name}</h3>
                <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  {v.location} · {formatINR(v.hourlyOperatingCost)}/hr
                </p>

                <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <p className="text-slate-500 font-medium">Capacity</p>
                    <p className="text-lg font-extrabold text-slate-900 tabular-nums">{v.capacity}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <p className="text-slate-500 font-medium">Booked Events</p>
                    <p className="text-lg font-extrabold text-slate-900 tabular-nums">{v.bookedEventsCount || 0}</p>
                  </div>
                </div>

                {v.capacityExceeded && (
                  <div className="mt-3 flex items-center gap-1.5 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    Capacity violation detected on booked event!
                  </div>
                )}

                {isClosed && v.closedReason && (
                  <p className="mt-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-2.5">
                    <strong>Closed:</strong> {v.closedReason}
                  </p>
                )}

                {v.bookedEvents?.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {v.bookedEvents.slice(0, 4).map((ev) => (
                      <span
                        key={ev._id}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                          ev.expectedAttendance > v.capacity
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-blue-50 text-blue-800'
                        }`}
                        title={`${ev.title} (${ev.expectedAttendance} attendees) · ${ev.date} ${ev.startTime}-${ev.endTime}`}
                      >
                        {ev.code} ({ev.expectedAttendance})
                      </span>
                    ))}
                    {v.bookedEvents.length > 4 && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[11px]">
                        +{v.bookedEvents.length - 4} more
                      </span>
                    )}
                  </div>
                )}

                <div className="mt-4 pt-3 border-t border-slate-100 flex justify-end mt-auto">
                  <button
                    onClick={() => handleToggleStatus(v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                      isClosed
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                        : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                    }`}
                  >
                    {isClosed ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    {isClosed ? 'Reopen Venue' : 'Close Venue'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Venue: ${editing.name}` : 'Add New Venue'}
        subtitle="Venue capacities and open/closed status are strictly enforced by the scheduler."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Venue Name *</label>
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
                placeholder="Auto e.g. VEN-11"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Capacity (seats) *</label>
              <input
                type="number"
                min="1"
                value={form.capacity}
                onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Type</label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="Auditorium">Auditorium</option>
                <option value="Hall">Hall</option>
                <option value="Seminar">Seminar</option>
                <option value="Lab">Lab</option>
                <option value="Outdoor">Outdoor</option>
                <option value="Sports">Sports</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Hourly Operating Cost (₹)</label>
              <input
                type="number"
                min="0"
                value={form.hourlyOperatingCost}
                onChange={(e) => setForm({ ...form, hourlyOperatingCost: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Location</label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Facilities (comma-separated)</label>
              <input
                type="text"
                value={form.facilities}
                onChange={(e) => setForm({ ...form, facilities: e.target.value })}
                placeholder="AC, 4K Projector, Wi-Fi 6"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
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
              {saving ? 'Saving...' : editing ? 'Save Venue' : 'Add Venue'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Venue"
        message={`Delete "${deleteTarget?.name}"? Events linked to it will lose their venue reference.`}
      />
    </div>
  );
}
