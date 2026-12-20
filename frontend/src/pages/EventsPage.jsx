import React, { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  CalendarRange,
  MapPin,
  Clock,
  Users,
  Boxes,
  AlertTriangle,
} from 'lucide-react';
import api from '../api/client';
import Badge from '../components/Badge';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';
import { useToast } from '../components/Toast';
import { extractErrorMessage, formatDate, formatINR } from '../utils/format';

const EMPTY_FORM = {
  code: '',
  title: '',
  type: 'Technical',
  description: '',
  venue: '',
  venueRef: '',
  date: '2026-12-20',
  startTime: '10:00',
  endTime: '12:00',
  plannedBudget: 15000,
  operatingCost: 15000,
  requiredVolunteers: 2,
  priority: 'Medium',
  status: 'Planned',
  expectedAttendance: 150,
  speakerRequired: false,
  speakerName: '',
  speakerStatus: 'Not Required',
  assignedVolunteers: [],
  resourceAllocations: [],
};

export default function EventsPage() {
  const { notifyDataChanged, refreshTick } = useOutletContext();
  const { showToast } = useToast();

  const [events, setEvents] = useState([]);
  const [venues, setVenues] = useState([]);
  const [volunteers, setVolunteers] = useState([]);
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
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
      const [evRes, venRes, volRes, resRes] = await Promise.all([
        api.get('/events', {
          params: {
            type: typeFilter,
            status: statusFilter,
            search: search.trim() || undefined,
          },
        }),
        api.get('/venues'),
        api.get('/volunteers'),
        api.get('/resources'),
      ]);
      setEvents(Array.isArray(evRes.data) ? evRes.data : []);
      setVenues(Array.isArray(venRes.data) ? venRes.data : []);
      setVolunteers(Array.isArray(volRes.data) ? volRes.data : []);
      setResources(Array.isArray(resRes.data?.items) ? resRes.data.items : []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load events.'));
    } finally {
      setLoading(false);
    }
  }, [typeFilter, statusFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshTick]);

  const openAdd = () => {
    setEditing(null);
    setFormError('');
    const openVenues = venues.filter((v) => v.status === 'Available');
    const defaultVenue = openVenues.find((v) => Number(v.capacity) >= 150) || openVenues[0] || venues[0];
    setForm({
      ...EMPTY_FORM,
      venue: defaultVenue?.name || '',
      venueRef: defaultVenue?._id || '',
      expectedAttendance: defaultVenue ? Math.min(150, Number(defaultVenue.capacity) || 150) : 100,
    });
    setModalOpen(true);
  };

  const openEdit = (ev) => {
    setEditing(ev);
    setFormError('');
    const matchedVenue =
      venues.find((v) => String(v._id) === String(ev.venueRef)) ||
      venues.find((v) => (v.name || '').trim().toLowerCase() === (ev.venue || '').trim().toLowerCase());
    setForm({
      code: ev.code || '',
      title: ev.title || '',
      type: ev.type || 'Technical',
      description: ev.description || '',
      venue: matchedVenue?.name || ev.venue || '',
      venueRef: matchedVenue?._id || ev.venueRef || '',
      date: ev.date || '2026-12-20',
      startTime: ev.startTime || '10:00',
      endTime: ev.endTime || '12:00',
      plannedBudget: ev.plannedBudget ?? 0,
      operatingCost: ev.operatingCost ?? ev.plannedBudget ?? 0,
      requiredVolunteers: ev.requiredVolunteers ?? 2,
      priority: ev.priority || 'Medium',
      status: ev.status || 'Planned',
      expectedAttendance: ev.expectedAttendance ?? 100,
      speakerRequired: Boolean(ev.speakerRequired),
      speakerName: ev.speakerName || '',
      speakerStatus: ev.speakerStatus || 'Not Required',
      assignedVolunteers: (ev.assignedVolunteers || []).map((v) => v._id || v),
      resourceAllocations: (ev.resourceAllocations || []).map((r) => ({
        resource: r.resource?._id || r.resource,
        quantity: r.quantity || 1,
      })),
    });
    setModalOpen(true);
  };

  const toggleVolunteer = (volId) => {
    setForm((prev) => {
      const exists = prev.assignedVolunteers.includes(volId);
      return {
        ...prev,
        assignedVolunteers: exists
          ? prev.assignedVolunteers.filter((id) => id !== volId)
          : [...prev.assignedVolunteers, volId],
      };
    });
  };

  const addResourceRow = () => {
    if (!resources.length) return;
    setForm((prev) => ({
      ...prev,
      resourceAllocations: [...prev.resourceAllocations, { resource: resources[0]._id, quantity: 1 }],
    }));
  };

  const updateResourceRow = (index, key, value) => {
    setForm((prev) => ({
      ...prev,
      resourceAllocations: prev.resourceAllocations.map((row, idx) =>
        idx === index ? { ...row, [key]: key === 'quantity' ? Math.max(1, Number(value) || 1) : value } : row
      ),
    }));
  };

  const removeResourceRow = (index) => {
    setForm((prev) => ({
      ...prev,
      resourceAllocations: prev.resourceAllocations.filter((_, idx) => idx !== index),
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.title.trim()) {
      const msg = 'Event title is required.';
      setFormError(msg);
      showToast(msg, 'warning');
      return;
    }
    if (!form.venue.trim() && !form.venueRef) {
      const msg = 'Please select a venue for the event.';
      setFormError(msg);
      showToast(msg, 'warning');
      return;
    }
    if (form.startTime >= form.endTime) {
      const msg = 'End time must be after start time.';
      setFormError(msg);
      showToast(msg, 'warning');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        code: form.code?.trim() ? form.code.trim().toUpperCase() : undefined,
        venueRef: form.venueRef || undefined,
        plannedBudget: Number(form.plannedBudget) || 0,
        operatingCost: Number(form.operatingCost) || Number(form.plannedBudget) || 0,
        requiredVolunteers: Number(form.requiredVolunteers) || 0,
        expectedAttendance: Number(form.expectedAttendance) || 0,
      };
      if (editing) {
        await api.put(`/events/${editing._id}`, payload);
        showToast('Event updated & conflicts re-checked.');
      } else {
        await api.post('/events', payload);
        showToast('Event created & saved to MongoDB.');
      }
      setModalOpen(false);
      await loadData();
      notifyDataChanged();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Failed to save event.');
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
      await api.delete(`/events/${deleteTarget._id}`);
      showToast(`Event ${deleteTarget.code} deleted.`);
      setDeleteTarget(null);
      await loadData();
      notifyDataChanged();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const typeCounts = {
    All: events.length,
    Technical: events.filter((e) => e.type === 'Technical').length,
    Cultural: events.filter((e) => e.type === 'Cultural').length,
    Sports: events.filter((e) => e.type === 'Sports').length,
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Event Type Pill Tabs + Action Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {['All', 'Technical', 'Cultural', 'Sports'].map((t) => (
            <button
              key={t}
              onClick={() => setTypeFilter(t)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                typeFilter === t
                  ? 'bg-navy-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              {t} {typeFilter === 'All' && <span className="ml-1 opacity-75 tabular-nums">{typeCounts[t]}</span>}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search events or venue..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-navy-700/20"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="All">All Statuses</option>
            <option value="Planned">Planned</option>
            <option value="Active">Active</option>
            <option value="Rescheduled">Rescheduled</option>
            <option value="At Risk">At Risk</option>
            <option value="Completed">Completed</option>
            <option value="Cancelled">Cancelled</option>
          </select>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-navy-900 text-white text-sm font-semibold hover:bg-navy-800 transition-colors shadow-xs"
          >
            <Plus className="w-4 h-4" />
            New Event
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl p-4 text-sm">{error}</div>
      )}

      {loading ? (
        <LoadingSpinner label="Loading festival events..." />
      ) : events.length === 0 ? (
        <EmptyState
          icon={CalendarRange}
          title="No events match your filters"
          description="Create a new festival event or clear the current filter selection."
          action={
            <button onClick={openAdd} className="px-4 py-2 rounded-xl bg-navy-900 text-white text-sm font-semibold">
              Create Event
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {events.map((ev) => (
            <div
              key={ev._id}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs hover:shadow-md hover:border-slate-300 transition-all flex flex-col"
            >
              {/* Top row */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-extrabold text-navy-900 bg-slate-100 px-2 py-0.5 rounded-md">
                    {ev.code}
                  </span>
                  <Badge variant={ev.type}>{ev.type}</Badge>
                  <Badge variant={ev.status} dot>
                    {ev.status}
                  </Badge>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => openEdit(ev)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-navy-900 hover:bg-slate-100 transition-colors"
                    title="Edit event"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setDeleteTarget(ev)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                    title="Delete event"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <h3 className="mt-3 text-base font-bold text-slate-900 leading-snug">{ev.title}</h3>
              {ev.description && (
                <p className="mt-1 text-xs text-slate-500 line-clamp-2">{ev.description}</p>
              )}

              {/* Schedule & Venue */}
              <div className="mt-3.5 space-y-1.5 text-xs text-slate-600">
                <div className="flex items-center gap-2">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate font-medium">{ev.venue}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>
                    {formatDate(ev.date)} · {ev.startTime}–{ev.endTime} ({ev.durationHours}h)
                  </span>
                </div>
              </div>

              {/* Budget bar */}
              <div className="mt-4 pt-3.5 border-t border-slate-100">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-slate-500 font-medium">Budget Spend</span>
                  <span className={`font-bold tabular-nums ${ev.isOverBudget ? 'text-rose-600' : 'text-slate-900'}`}>
                    {formatINR(ev.actualSpent)} / {formatINR(ev.plannedBudget)}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      ev.isOverBudget
                        ? 'bg-rose-500'
                        : ev.budgetUtilizationPct >= 90
                        ? 'bg-amber-500'
                        : 'bg-navy-800'
                    }`}
                    style={{ width: `${Math.min(100, ev.budgetUtilizationPct)}%` }}
                  />
                </div>
              </div>

              {/* Footer stats */}
              <div className="mt-3.5 flex items-center justify-between gap-2 text-xs pt-2">
                <div className="flex items-center gap-3">
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      ev.volunteerShortage > 0 ? 'text-rose-600' : 'text-slate-600'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    {ev.assignedVolunteers?.length || 0}/{ev.requiredVolunteers}
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                    <Boxes className="w-3.5 h-3.5" />
                    {ev.resourceAllocations?.length || 0} res
                  </span>
                </div>
                {(ev.isOverBudget || ev.volunteerShortage > 0) && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {ev.isOverBudget ? 'Over budget' : `-${ev.volunteerShortage} staff`}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.code}: ${editing.title}` : 'Create Festival Event'}
        subtitle="Assign volunteers and resources below — conflicts are detected automatically."
        size="xl"
      >
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Event Title *</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g., Robotics Speed Trial"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Event Code (optional)</label>
              <input
                type="text"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                placeholder="Auto e.g. EVT-21"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm uppercase"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Event Type *</label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="Technical">Technical</option>
                <option value="Cultural">Cultural</option>
                <option value="Sports">Sports</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="Planned">Planned</option>
                <option value="Active">Active</option>
                <option value="Rescheduled">Rescheduled</option>
                <option value="At Risk">At Risk</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Venue (capacity &amp; status validated) *</label>
              <select
                value={form.venueRef || ''}
                onChange={(e) => {
                  const sel = venues.find((v) => v._id === e.target.value);
                  setForm({ ...form, venueRef: sel?._id || '', venue: sel?.name || '' });
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                required
              >
                <option value="">Select a venue...</option>
                {venues.map((v) => (
                  <option key={v._id} value={v._id} disabled={v.status === 'Closed' && form.status !== 'Completed'}>
                    {v.code} — {v.name} (Cap: {v.capacity} · {v.status} · ₹{v.hourlyOperatingCost}/hr)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Date *</label>
              <input
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Start Time *</label>
              <input
                type="time"
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">End Time *</label>
              <input
                type="time"
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Planned Budget (₹) *</label>
              <input
                type="number"
                min="0"
                value={form.plannedBudget}
                onChange={(e) => setForm({ ...form, plannedBudget: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Required Volunteers</label>
              <input
                type="number"
                min="0"
                value={form.requiredVolunteers}
                onChange={(e) => setForm({ ...form, requiredVolunteers: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Expected Attendance</label>
              <input
                type="number"
                min="0"
                value={form.expectedAttendance}
                onChange={(e) => setForm({ ...form, expectedAttendance: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                placeholder="Brief overview of the event..."
              />
            </div>
          </div>

          {/* Assign Volunteers */}
          <div className="pt-3 border-t border-slate-200">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
              Assign Volunteers ({form.assignedVolunteers.length} selected / {form.requiredVolunteers} required)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-44 overflow-y-auto pr-1">
              {volunteers.map((vol) => {
                const checked = form.assignedVolunteers.includes(vol._id);
                return (
                  <label
                    key={vol._id}
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition-colors ${
                      checked
                        ? 'border-navy-700 bg-navy-900/5 text-navy-900'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleVolunteer(vol._id)}
                      className="rounded border-slate-300"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold truncate">{vol.name}</p>
                      <p className="text-[10px] text-slate-500 truncate">
                        {vol.role} · {vol.availability}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Allocate Resources */}
          <div className="pt-3 border-t border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Allocate Resources
              </label>
              <button
                type="button"
                onClick={addResourceRow}
                className="text-xs font-bold text-indigo-700 hover:text-indigo-900 inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Resource
              </button>
            </div>
            {form.resourceAllocations.length === 0 ? (
              <p className="text-xs text-slate-400">No resources allocated yet.</p>
            ) : (
              <div className="space-y-2">
                {form.resourceAllocations.map((row, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      value={row.resource}
                      onChange={(e) => updateResourceRow(idx, 'resource', e.target.value)}
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    >
                      {resources.map((r) => (
                        <option key={r._id} value={r._id}>
                          {r.code} – {r.name} (Stock: {r.totalQuantity} {r.unit}, {r.condition})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      value={row.quantity}
                      onChange={(e) => updateResourceRow(idx, 'quantity', e.target.value)}
                      className="w-20 px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => removeResourceRow(idx)}
                      className="p-2 rounded-lg text-rose-500 hover:bg-rose-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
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
              {saving ? 'Saving...' : editing ? 'Save Event' : 'Create Event'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Event"
        message={`Delete "${deleteTarget?.code}: ${deleteTarget?.title}"? Associated expenses will remain in the ledger as General Ops.`}
      />
    </div>
  );
}
