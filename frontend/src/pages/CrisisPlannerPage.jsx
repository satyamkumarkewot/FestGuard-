import React, { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  Play,
  RotateCcw,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Download,
  GitBranch,
  History,
  Table2,
  ShieldCheck,
  Loader2,
  MicOff,
  Building2,
  TrendingDown,
  Search,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import api from '../api/client';
import Badge from '../components/Badge';
import Modal from '../components/Modal';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';
import { useToast } from '../components/Toast';
import { exportToCSV, extractErrorMessage, formatDateTime, formatINR } from '../utils/format';

export default function CrisisPlannerPage() {
  const { notifyDataChanged, refreshTick } = useOutletContext();
  const { showToast } = useToast();

  const [disruptions, setDisruptions] = useState([]);
  const [revisions, setRevisions] = useState([]);
  const [changeLogs, setChangeLogs] = useState([]);
  const [validation, setValidation] = useState(null);
  const [score, setScore] = useState(null);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [activeTab, setActiveTab] = useState('schedule'); // schedule | changelog | validation
  const [selectedUpdate, setSelectedUpdate] = useState(null);
  const [logFilterUpdate, setLogFilterUpdate] = useState('All');
  const [expandedLogId, setExpandedLogId] = useState(null);
  const [venueEvalOpen, setVenueEvalOpen] = useState(false);
  const [venueEvalLoading, setVenueEvalLoading] = useState(false);
  const [venueEvalData, setVenueEvalData] = useState(null);

  const handleEvaluateWorkshopVenues = async () => {
    setVenueEvalOpen(true);
    setVenueEvalLoading(true);
    try {
      const res = await api.post('/planner/scenarios/find-venue', {
        eventCode: 'EVT-WS200',
        attendance: 200,
      });
      setVenueEvalData(res.data);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to evaluate alternative venues.'), 'error');
    } finally {
      setVenueEvalLoading(false);
    }
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [disRes, revRes, logRes, valRes, scoreRes] = await Promise.all([
        api.get('/planner/disruptions'),
        api.get('/planner/revisions'),
        api.get('/planner/changelog'),
        api.get('/planner/validate'),
        api.get('/planner/score'),
      ]);
      setDisruptions(disRes.data);
      setRevisions(revRes.data);
      setChangeLogs(logRes.data);
      setValidation(valRes.data);
      setScore(scoreRes.data);
      if (revRes.data.length > 0) {
        setSelectedUpdate((prev) =>
          prev !== null && revRes.data.some((r) => r.updateNumber === prev)
            ? prev
            : revRes.data[revRes.data.length - 1].updateNumber
        );
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to load crisis planner data.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll, refreshTick]);

  const handleRunNextStep = async () => {
    setBusy('step');
    try {
      const res = await api.post('/planner/demo/run-step');
      showToast(
        `${res.data.disruption.title} processed (${res.data.changeLogsCreated} change(s) logged).`,
        'warning'
      );
      setSelectedUpdate(res.data.revision.updateNumber);
      await loadAll();
      notifyDataChanged();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const handleRebuildBaseline = async () => {
    setBusy('baseline');
    try {
      await api.post('/planner/baseline');
      showToast('Baseline feasible schedule (#0) rebuilt and validated.');
      setSelectedUpdate(0);
      await loadAll();
      notifyDataChanged();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const handleResetDemo = async () => {
    setBusy('reset');
    try {
      await api.post('/planner/demo/reset');
      showToast('Demo reset to clean Baseline #0 (₹5,00,000 budget, 10 open venues, 30 events, 50 volunteers).');
      setSelectedUpdate(0);
      setLogFilterUpdate('All');
      await loadAll();
      notifyDataChanged();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  };

  const activeRevision =
    revisions.find((r) => r.updateNumber === selectedUpdate) ||
    revisions[revisions.length - 1] ||
    null;

  const filteredLogs =
    logFilterUpdate === 'All'
      ? changeLogs
      : changeLogs.filter((l) => String(l.updateNumber) === String(logFilterUpdate));

  const nextStepIdx = disruptions.length;
  const nextStepLabels = [
    'Run Update #1: Speaker Cancels',
    'Run Update #2: Close 2 Venues (incl. EVT-WS200)',
    'Run Update #3: Sponsor Withdraws (₹5L → ₹3.5L)',
  ];

  const handleExportSchedule = () => {
    if (!activeRevision?.eventsSnapshot?.length) return;
    exportToCSV(
      `festguard-schedule-update-${activeRevision.updateNumber}.csv`,
      activeRevision.eventsSnapshot.map((e) => ({
        EventID: e.eventCode,
        EventName: e.eventName,
        Date: e.date,
        TimeSlot: e.timeSlot,
        Venue: e.venue,
        VenueCapacity: e.venueCapacity,
        ExpectedAttendance: e.expectedAttendance,
        RequiredVolunteers: e.requiredVolunteers,
        AssignedVolunteers: e.assignedVolunteers,
        Priority: e.priority,
        OperatingCost: e.operatingCost,
        Status: e.status,
      }))
    );
  };

  const handleExportChangeLog = () => {
    if (!filteredLogs.length) return;
    exportToCSV(
      'festguard-change-log.csv',
      filteredLogs.map((l) => ({
        UpdateNumber: l.updateNumber,
        EventID: l.eventCode,
        EventTitle: l.eventTitle,
        PreviousVenue: l.previousVenue,
        PreviousSlot: l.previousSlot,
        NewVenue: l.newVenue,
        NewSlot: l.newSlot,
        PreviousCost: l.previousCost,
        RevisedCost: l.revisedCost,
        StaffingChange: l.staffingChange,
        Status: l.eventStatus,
        Reason: l.reason,
      }))
    );
  };

  if (loading && !revisions.length) return <LoadingSpinner label="Loading Crisis Planner engine..." fullHeight />;

  // Look for the exact demo workshop EVT-WS200 across the active revision & change logs
  const demoWsRow = activeRevision?.eventsSnapshot?.find((e) => e.eventCode === 'EVT-WS200');
  const demoWsLog = changeLogs.find((l) => l.eventCode === 'EVT-WS200');

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Control Room Hero */}
      <div className="rounded-2xl bg-gradient-to-r from-navy-900 via-navy-800 to-indigo-950 text-white p-6 shadow-lg">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-bold text-blue-200">
                <GitBranch className="w-3.5 h-3.5" /> Official Disruption Sequencer
              </span>
              {score && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-[11px] font-bold text-emerald-200 tabular-nums">
                  Score: {score.totalScore}/100 ({score.grade})
                </span>
              )}
              {validation && (
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                    validation.isValid
                      ? 'bg-emerald-500/20 border-emerald-400/35 text-emerald-200'
                      : 'bg-rose-500/25 border-rose-400/40 text-rose-100'
                  }`}
                >
                  {validation.isValid ? 'All Hard Constraints Valid' : `${validation.totalHardViolations} Violation(s)`}
                </span>
              )}
            </div>
            <h2 className="font-display text-2xl font-extrabold">
              Chronological Crisis Management &amp; Revised Schedules
            </h2>
            <p className="text-sm text-slate-300 mt-1 max-w-2xl">
              Step through the official 3-update sequence using real constraint solving — preserving completed events, rejecting under-capacity venues, cutting spend within revised budget, and recording every decision reason in MongoDB.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            {nextStepIdx < 3 ? (
              <button
                onClick={handleRunNextStep}
                disabled={Boolean(busy)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-navy-950 text-xs sm:text-sm font-extrabold shadow-md disabled:opacity-60 transition-colors"
              >
                {busy === 'step' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                {nextStepLabels[nextStepIdx]}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 text-xs font-bold">
                <CheckCircle2 className="w-4 h-4" /> All 3 Updates Applied
              </span>
            )}
            <button
              onClick={handleRebuildBaseline}
              disabled={Boolean(busy)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-semibold disabled:opacity-60"
            >
              {busy === 'baseline' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
              Re-Validate
            </button>
            <button
              onClick={handleResetDemo}
              disabled={Boolean(busy)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/35 text-rose-100 text-xs font-semibold disabled:opacity-60"
            >
              {busy === 'reset' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
              Reset Demo
            </button>
          </div>
        </div>

        {/* 4-Step Timeline Strip */}
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { num: 0, label: 'Baseline (#0)', desc: '30 events · ₹5,00,000', icon: ShieldCheck },
            { num: 1, label: 'Update #1', desc: 'Speaker Cancels (EVT-SPK)', icon: MicOff },
            { num: 2, label: 'Update #2', desc: '2 Venues Close (VEN-05/09)', icon: Building2 },
            { num: 3, label: 'Update #3', desc: 'Sponsor Cut → ₹3,50,000', icon: TrendingDown },
          ].map((step) => {
            const done = step.num === 0 ? revisions.some((r) => r.updateNumber === 0) : disruptions.some((d) => d.updateNumber === step.num);
            const active = selectedUpdate === step.num;
            const Icon = step.icon;
            return (
              <button
                key={step.num}
                disabled={!done}
                onClick={() => setSelectedUpdate(step.num)}
                className={`text-left p-3.5 rounded-xl border transition-all ${
                  active
                    ? 'bg-white text-navy-900 border-white shadow-md'
                    : done
                    ? 'bg-white/10 text-white border-white/20 hover:bg-white/15'
                    : 'bg-white/5 text-slate-400 border-white/10 opacity-60 cursor-not-allowed'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold">{step.label}</span>
                  <Icon className="w-4 h-4 opacity-80" />
                </div>
                <p className={`text-[11px] mt-1 ${active ? 'text-slate-600' : 'text-slate-300'}`}>
                  {step.desc}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Exact Official Demo Case Spotlight (EVT-WS200: 200 attendees, 120 rejected, 220 selected) */}
      {demoWsRow && (
        <div className="bg-gradient-to-r from-indigo-50 via-white to-blue-50 rounded-2xl border border-indigo-200/80 p-5 shadow-xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <Badge variant="navy">DEMO CASE</Badge>
                <span className="text-xs font-bold text-indigo-700">
                  200-Attendee Workshop Venue Relocation (120 vs 220)
                </span>
              </div>
              <h3 className="text-base font-extrabold text-slate-900 mt-1.5">
                {demoWsRow.eventCode}: {demoWsRow.eventName} ({demoWsRow.expectedAttendance} attendees)
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                {demoWsLog ? (
                  <>
                    <strong>Decision:</strong> {demoWsLog.reason}
                  </>
                ) : (
                  'Currently seated at Main Tech Hall (VEN-05, cap 250). Run Update #2 to watch the scheduler reject Innovation Room C (cap 120) and select Auditorium Annex B (cap 220).'
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs">
                <p className="text-slate-400 font-semibold">Current Venue</p>
                <p className="font-bold text-slate-900">
                  {demoWsRow.venue} (cap {demoWsRow.venueCapacity})
                </p>
              </div>
              <div className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs">
                <p className="text-slate-400 font-semibold">Slot</p>
                <p className="font-bold text-slate-900">{demoWsRow.date} {demoWsRow.timeSlot}</p>
              </div>
              <Badge variant={demoWsRow.status} dot>{demoWsRow.status}</Badge>
              <button
                onClick={handleEvaluateWorkshopVenues}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-navy-900 text-white text-xs font-bold hover:bg-navy-800 transition-colors"
              >
                <Search className="w-3.5 h-3.5" /> Evaluate All Venues
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-3 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setActiveTab('schedule')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
              activeTab === 'schedule' ? 'bg-navy-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            <Table2 className="w-4 h-4" />
            Revised Schedule {activeRevision ? `(#${activeRevision.updateNumber})` : ''}
          </button>
          <button
            onClick={() => setActiveTab('changelog')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
              activeTab === 'changelog' ? 'bg-navy-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            <History className="w-4 h-4" />
            Change Log ({changeLogs.length})
          </button>
          <button
            onClick={() => setActiveTab('validation')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
              activeTab === 'validation' ? 'bg-navy-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            Constraint Validator
          </button>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'schedule' && (
            <button
              onClick={handleExportSchedule}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" /> Export Schedule CSV
            </button>
          )}
          {activeTab === 'changelog' && (
            <>
              <select
                value={logFilterUpdate}
                onChange={(e) => setLogFilterUpdate(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="All">All Updates</option>
                {disruptions.map((d) => (
                  <option key={d._id} value={d.updateNumber}>
                    Update #{d.updateNumber}
                  </option>
                ))}
              </select>
              <button
                onClick={handleExportChangeLog}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
            </>
          )}
        </div>
      </div>

      {/* TAB 1: REVISED SCHEDULE */}
      {activeTab === 'schedule' && activeRevision && (
        <div className="space-y-4">
          {/* Revision summary strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            <div className="bg-white rounded-xl border border-slate-200/80 p-3">
              <p className="text-[10px] font-bold uppercase text-slate-400">Revised Budget</p>
              <p className="text-sm font-extrabold text-slate-900 tabular-nums">{formatINR(activeRevision.revisedBudget)}</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200/80 p-3">
              <p className="text-[10px] font-bold uppercase text-slate-400">Total Spending</p>
              <p className={`text-sm font-extrabold tabular-nums ${activeRevision.totalSpending > activeRevision.revisedBudget ? 'text-rose-600' : 'text-slate-900'}`}>
                {formatINR(activeRevision.totalSpending)}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200/80 p-3">
              <p className="text-[10px] font-bold uppercase text-slate-400">Remaining</p>
              <p className="text-sm font-extrabold text-emerald-700 tabular-nums">{formatINR(activeRevision.remainingFunds)}</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200/80 p-3">
              <p className="text-[10px] font-bold uppercase text-slate-400">Completed</p>
              <p className="text-sm font-extrabold text-slate-900 tabular-nums">{activeRevision.counts?.completedEvents || 0}</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200/80 p-3">
              <p className="text-[10px] font-bold uppercase text-slate-400">Rescheduled</p>
              <p className="text-sm font-extrabold text-amber-700 tabular-nums">{activeRevision.counts?.rescheduledEvents || 0}</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200/80 p-3">
              <p className="text-[10px] font-bold uppercase text-slate-400">Cancelled</p>
              <p className="text-sm font-extrabold text-rose-600 tabular-nums">{activeRevision.counts?.cancelledEvents || 0}</p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{activeRevision.label}</h3>
              <span className="text-xs text-slate-500">
                {activeRevision.eventsSnapshot.length} events · Budget util {activeRevision.budgetUtilizationPct.toFixed(1)}%
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Event ID</th>
                    <th className="px-4 py-3">Event Name</th>
                    <th className="px-4 py-3">Time Slot</th>
                    <th className="px-4 py-3">Venue</th>
                    <th className="px-3 py-3 text-right">Cap (Att)</th>
                    <th className="px-3 py-3 text-center">Req Vol</th>
                    <th className="px-3 py-3 text-center">Assigned</th>
                    <th className="px-3 py-3">Priority</th>
                    <th className="px-4 py-3 text-right">Op. Cost</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeRevision.eventsSnapshot.map((row) => (
                    <tr
                      key={row.eventCode}
                      className={`hover:bg-slate-50 transition-colors ${
                        row.eventCode === 'EVT-WS200' ? 'bg-indigo-50/40' : ''
                      } ${row.status === 'Cancelled' ? 'opacity-65' : ''}`}
                    >
                      <td className="px-4 py-2.5 font-extrabold text-navy-900 whitespace-nowrap">
                        {row.eventCode}
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-slate-800 max-w-[220px] truncate">
                        {row.eventName}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                        {row.date.slice(5)} · {row.timeSlot}
                      </td>
                      <td className="px-4 py-2.5 text-xs font-medium text-slate-700 whitespace-nowrap">
                        {row.venue}
                      </td>
                      <td className={`px-3 py-2.5 text-right tabular-nums text-xs font-bold ${row.status !== 'Cancelled' && row.expectedAttendance > row.venueCapacity ? 'text-rose-600' : 'text-slate-700'}`}>
                        {row.status === 'Cancelled' ? '-' : `${row.venueCapacity} (${row.expectedAttendance})`}
                      </td>
                      <td className="px-3 py-2.5 text-center tabular-nums text-xs text-slate-600">
                        {row.requiredVolunteers}
                      </td>
                      <td className={`px-3 py-2.5 text-center tabular-nums text-xs font-bold ${row.status !== 'Cancelled' && row.assignedVolunteers < row.requiredVolunteers ? 'text-rose-600' : 'text-emerald-700'}`}>
                        {row.assignedVolunteers}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge variant={row.priority}>{row.priority}</Badge>
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums font-bold text-slate-900 whitespace-nowrap">
                        {formatINR(row.operatingCost)}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge variant={row.status} dot>{row.status}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CHANGE LOG */}
      {activeTab === 'changelog' && (
        filteredLogs.length === 0 ? (
          <EmptyState
            icon={History}
            title="No disruptions processed yet"
            description="Click 'Run Update #1' above to process the first disruption and generate audited Change Log records."
          />
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Update #</th>
                    <th className="px-4 py-3">Event</th>
                    <th className="px-4 py-3">Previous Venue &amp; Slot</th>
                    <th className="px-4 py-3">New Venue &amp; Slot</th>
                    <th className="px-4 py-3 text-right">Prev → Rev Cost</th>
                    <th className="px-4 py-3">Staffing Change</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 min-w-[260px]">Reason for Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLogs.map((l) => {
                    const isOpen = expandedLogId === l._id;
                    const exp = l.explanation || {};
                    const hasExplanation = Boolean(exp.problemDetected || exp.whySelected || (exp.alternativesConsidered || []).length);
                    return (
                      <React.Fragment key={l._id}>
                        <tr className="hover:bg-slate-50 align-top">
                          <td className="px-4 py-3 font-extrabold text-navy-900 whitespace-nowrap">
                            #{l.updateNumber}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <p className="font-bold text-slate-900">{l.eventCode}</p>
                            <p className="text-[11px] text-slate-500 truncate max-w-[150px]">{l.eventTitle}</p>
                          </td>
                          <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                            <p className="font-medium">{l.previousVenue}</p>
                            <p className="text-[11px] text-slate-400">{l.previousSlot}</p>
                          </td>
                          <td className="px-4 py-3 text-slate-800 whitespace-nowrap">
                            <p className="font-bold">{l.newVenue}</p>
                            <p className="text-[11px] text-slate-500">{l.newSlot}</p>
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                            <span className="text-slate-400 line-through mr-1">{formatINR(l.previousCost)}</span>
                            <span className="font-bold text-slate-900">{formatINR(l.revisedCost)}</span>
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-700 whitespace-nowrap">
                            {l.staffingChange}
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant={l.eventStatus} dot>{l.eventStatus}</Badge>
                          </td>
                          <td className="px-4 py-3 text-slate-600 leading-relaxed">
                            <p>{l.reason}</p>
                            <div className="mt-1.5 flex items-center justify-between gap-2">
                              <p className="text-[10px] text-slate-400">{formatDateTime(l.timestamp)}</p>
                              {hasExplanation && (
                                <button
                                  type="button"
                                  onClick={() => setExpandedLogId(isOpen ? null : l._id)}
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 hover:text-indigo-900"
                                >
                                  {isOpen ? 'Hide' : 'Why?'} Explanation
                                  {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                        {isOpen && hasExplanation && (
                          <tr className="bg-indigo-50/40">
                            <td colSpan={8} className="px-5 py-4">
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                                <div className="p-3 rounded-xl bg-white border border-indigo-100">
                                  <p className="text-[10px] font-bold uppercase text-indigo-600">Problem Detected</p>
                                  <p className="mt-1 text-slate-700">{exp.problemDetected || '-'}</p>
                                </div>
                                <div className="p-3 rounded-xl bg-white border border-indigo-100">
                                  <p className="text-[10px] font-bold uppercase text-indigo-600">Why Selected</p>
                                  <p className="mt-1 text-slate-700">{exp.whySelected || l.reason}</p>
                                </div>
                                <div className="p-3 rounded-xl bg-white border border-indigo-100">
                                  <p className="text-[10px] font-bold uppercase text-indigo-600">Financial Impact &amp; Capacity</p>
                                  <p className="mt-1 font-semibold text-slate-900">{exp.financialImpact}</p>
                                  <p className="text-slate-500 mt-0.5">Attendees accommodated: <strong>{exp.attendeesAccommodated ?? 0}</strong></p>
                                </div>
                                <div className="p-3 rounded-xl bg-white border border-indigo-100">
                                  <p className="text-[10px] font-bold uppercase text-indigo-600">Unresolved Items</p>
                                  <p className="mt-1 text-slate-700">{exp.unresolvedItems || 'None'}</p>
                                </div>
                                {(exp.alternativesConsidered || []).length > 0 && (
                                  <div className="p-3 rounded-xl bg-white border border-indigo-100 md:col-span-2">
                                    <p className="text-[10px] font-bold uppercase text-indigo-600">Alternatives Considered</p>
                                    <ul className="mt-1 list-disc list-inside text-slate-700 space-y-0.5">
                                      {exp.alternativesConsidered.map((alt, i) => (
                                        <li key={i}>{alt}</li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                                {(exp.constraintsChecked || []).length > 0 && (
                                  <div className="p-3 rounded-xl bg-white border border-indigo-100 md:col-span-2">
                                    <p className="text-[10px] font-bold uppercase text-indigo-600">Constraints Checked</p>
                                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                                      {exp.constraintsChecked.map((c, i) => (
                                        <span key={i} className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold ring-1 ring-emerald-200">
                                          ✓ {c}
                                        </span>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}

      {/* TAB 3: LIVE CONSTRAINT VALIDATOR */}
      {activeTab === 'validation' && validation && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: 'Venue Capacity', ok: validation.checks.venueCapacityOk, count: validation.counts.venueCapacityViolations },
              { label: 'No Closed Venues Used', ok: validation.checks.closedVenuesOk, count: validation.counts.closedVenueViolations },
              { label: 'Minimum Staffing', ok: validation.checks.staffingOk, count: validation.counts.staffingShortages },
              { label: 'Volunteer Shifts Valid', ok: validation.checks.volunteerShiftsOk, count: validation.counts.volunteerShiftViolations },
              { label: 'No Volunteer Overlaps', ok: validation.checks.volunteerOverlapsOk, count: validation.counts.volunteerOverlapConflicts },
              { label: 'No Schedule Conflicts', ok: validation.checks.scheduleConflictsOk, count: validation.counts.venueScheduleConflicts },
              { label: 'Speakers Confirmed', ok: validation.checks.speakersOk, count: validation.counts.speakerViolations },
              { label: 'Total Spend ≤ Budget', ok: validation.checks.budgetOk, count: validation.budgetExceeded ? 1 : 0 },
            ].map((chk) => (
              <div
                key={chk.label}
                className={`p-4 rounded-2xl border flex items-center justify-between ${
                  chk.ok
                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                <div>
                  <p className="text-xs font-bold">{chk.label}</p>
                  <p className="text-[11px] opacity-80 mt-0.5">
                    {chk.ok ? 'Passed' : `${chk.count} violation(s)`}
                  </p>
                </div>
                {chk.ok ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                ) : (
                  <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                )}
              </div>
            ))}
          </div>

          {validation.infeasibleCompletedEvents?.length > 0 && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                Infeasible Completed Events (0 Completion Credit Awarded):
              </p>
              {validation.infeasibleCompletedEvents.map((e) => (
                <p key={e.code}>
                  • <strong>{e.code} {e.title}:</strong> {e.violations.join(' | ')}
                </p>
              ))}
            </div>
          )}

          {validation.isValid && (
            <div className="p-5 rounded-2xl bg-white border border-emerald-200 flex items-center gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
              <div className="text-sm">
                <p className="font-bold text-slate-900">100% Hard-Constraint Compliant Schedule</p>
                <p className="text-xs text-slate-500">
                  Total spending {formatINR(validation.totalSpending)} ≤ Revised budget {formatINR(validation.revisedBudget)} ·{' '}
                  {validation.validCompletedEvents}/{validation.completedEvents} completed events verified feasible.
                </p>
              </div>
            </div>
          )}
        </div>
      )}
      {/* Scenario E: Live 200-Person Workshop Venue Evaluator Modal */}
      <Modal
        isOpen={venueEvalOpen}
        onClose={() => setVenueEvalOpen(false)}
        title="Alternative Venue Evaluation — 200-Attendee Workshop"
        subtitle="Real-time hard constraint check across all 10 venues (capacity, open status, slot booking, resources, staffing, budget)."
        size="xl"
      >
        {venueEvalLoading ? (
          <LoadingSpinner label="Evaluating all 10 venues against live MongoDB constraints..." />
        ) : venueEvalData ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-950 space-y-1">
              <p className="font-bold text-sm">{venueEvalData.event.code}: {venueEvalData.event.title}</p>
              <p><strong>Slot:</strong> {venueEvalData.slot.date} {venueEvalData.slot.startTime}-{venueEvalData.slot.endTime} · <strong>Attendance:</strong> {venueEvalData.event.expectedAttendance} · <strong>Revised Budget:</strong> {formatINR(venueEvalData.revisedBudget)}</p>
              <p className="pt-1"><strong>Decision Explanation:</strong> {venueEvalData.explanation.whySelected}</p>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Venue</th>
                    <th className="px-3 py-2.5 text-right">Cap</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Est. Cost</th>
                    <th className="px-3 py-2.5">Result</th>
                    <th className="px-3 py-2.5">Explanation / Rejection Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {venueEvalData.alternatives.map((a) => {
                    const isBest = venueEvalData.recommended?.code === a.code;
                    return (
                      <tr key={a.code} className={isBest ? 'bg-emerald-50/70' : ''}>
                        <td className="px-3 py-2.5 font-bold text-slate-900">
                          {a.code} · {a.name}
                          {a.isCurrent && <span className="ml-1.5 text-[10px] text-slate-500">(Current)</span>}
                        </td>
                        <td className={`px-3 py-2.5 text-right tabular-nums font-bold ${!a.checks.capacityOk ? 'text-rose-600' : 'text-slate-800'}`}>
                          {a.capacity}
                        </td>
                        <td className="px-3 py-2.5"><Badge variant={a.status}>{a.status}</Badge></td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{formatINR(a.estimatedEventCost)}</td>
                        <td className="px-3 py-2.5">
                          {isBest ? (
                            <Badge variant="Resolved">Recommended</Badge>
                          ) : a.feasible ? (
                            <Badge variant="Available">Feasible</Badge>
                          ) : (
                            <Badge variant="Critical">Rejected</Badge>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">
                          {a.feasible ? 'Passed all 6 hard constraints' : a.rejectionReasons.join(' · ')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
