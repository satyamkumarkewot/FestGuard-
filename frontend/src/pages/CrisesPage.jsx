import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import {
  ShieldAlert,
  AlertTriangle,
  Info,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  Check,
  RotateCcw,
} from 'lucide-react';
import api from '../api/client';
import StatCard from '../components/StatCard';
import Badge from '../components/Badge';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';
import { useToast } from '../components/Toast';
import { extractErrorMessage, formatDateTime } from '../utils/format';

export default function CrisesPage() {
  const { notifyDataChanged, refreshTick } = useOutletContext();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [alerts, setAlerts] = useState([]);
  const [counts, setCounts] = useState({ open: 0, critical: 0, warning: 0, informational: 0, resolved: 0 });
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');

  const [statusTab, setStatusTab] = useState('Open');
  const [severityFilter, setSeverityFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/alerts', {
        params: {
          status: statusTab,
          severity: severityFilter,
          type: typeFilter,
        },
      });
      setAlerts(res.data.items);
      setCounts(res.data.counts);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load crisis alerts.'));
    } finally {
      setLoading(false);
    }
  }, [statusTab, severityFilter, typeFilter]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshTick]);

  const handleScan = async () => {
    setScanning(true);
    try {
      const res = await api.post('/alerts/scan');
      showToast(
        `Scan complete: ${res.data.criticalCount} Critical, ${res.data.warningCount} Warning, ${res.data.infoCount} Info.`,
        res.data.criticalCount > 0 ? 'warning' : 'success'
      );
      await loadData();
      notifyDataChanged();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setScanning(false);
    }
  };

  const handleStatusChange = async (alert, nextStatus) => {
    try {
      await api.patch(`/alerts/${alert._id}/status`, { status: nextStatus });
      showToast(`Alert marked as ${nextStatus}.`);
      await loadData();
      notifyDataChanged();
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  const alertTypes = [
    'All',
    'Budget Overrun',
    'Low Budget',
    'Volunteer Shortage',
    'Volunteer Conflict',
    'Resource Double Booking',
    'Resource Shortage',
    'Schedule Conflict',
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard label="Critical Crises" value={counts.critical} subtext="Immediate action required" icon={ShieldAlert} accent={counts.critical > 0 ? 'rose' : 'emerald'} />
        <StatCard label="Warnings" value={counts.warning} subtext="Monitor & mitigate soon" icon={AlertTriangle} accent={counts.warning > 0 ? 'amber' : 'emerald'} />
        <StatCard label="Informational" value={counts.informational} subtext="Early-warning notices" icon={Info} accent="blue" />
        <StatCard label="Resolved History" value={counts.resolved} subtext="Cleared automatically or manually" icon={CheckCircle2} accent="emerald" />
      </div>

      {/* Controls */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {['Open', 'Active', 'Acknowledged', 'Resolved', 'All'].map((tab) => (
            <button
              key={tab}
              onClick={() => setStatusTab(tab)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                statusTab === tab ? 'bg-navy-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="All">All Severities</option>
            <option value="Critical">Critical</option>
            <option value="Warning">Warning</option>
            <option value="Informational">Informational</option>
          </select>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          >
            {alertTypes.map((t) => (
              <option key={t} value={t}>{t === 'All' ? 'All Alert Types' : t}</option>
            ))}
          </select>
          <button
            onClick={handleScan}
            disabled={scanning}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-navy-900 text-white text-sm font-semibold hover:bg-navy-800 disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${scanning ? 'animate-spin' : ''}`} />
            {scanning ? 'Scanning...' : 'Run Crisis Scan'}
          </button>
          <button
            onClick={() => navigate('/recommendations')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 text-sm font-semibold hover:bg-indigo-100"
          >
            <Sparkles className="w-4 h-4" />
            Get AI Fixes
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl p-4 text-sm">{error}</div>
      )}

      {loading ? (
        <LoadingSpinner label="Analyzing crisis log..." />
      ) : alerts.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="No alerts match this filter"
          description="Great news — or switch to 'All' / 'Resolved' to inspect past crisis history."
        />
      ) : (
        <div className="space-y-3">
          {alerts.map((alert) => {
            const borderClass =
              alert.status === 'Resolved'
                ? 'border-slate-200 opacity-85'
                : alert.severity === 'Critical'
                ? 'border-l-4 border-l-rose-500 border-slate-200'
                : alert.severity === 'Warning'
                ? 'border-l-4 border-l-amber-500 border-slate-200'
                : 'border-l-4 border-l-sky-500 border-slate-200';

            return (
              <div
                key={alert._id}
                className={`bg-white rounded-2xl border p-5 shadow-xs transition-all hover:shadow-md ${borderClass}`}
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <Badge variant={alert.severity} dot>
                        {alert.severity}
                      </Badge>
                      <Badge variant={alert.status}>{alert.status}</Badge>
                      <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">
                        {alert.type}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Entity: {alert.entityType}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900">{alert.title}</h3>
                    <p className="text-sm text-slate-600 mt-1 leading-relaxed">{alert.message}</p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
                      <span>Detected: {formatDateTime(alert.detectedAt)}</span>
                      <span>Last seen: {formatDateTime(alert.lastSeenAt)}</span>
                      {alert.resolvedAt && (
                        <span className="text-emerald-600 font-medium">
                          Resolved: {formatDateTime(alert.resolvedAt)} — {alert.resolutionNote}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {alert.status === 'Active' && (
                      <button
                        onClick={() => handleStatusChange(alert, 'Acknowledged')}
                        className="px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-800 text-xs font-semibold hover:bg-amber-100 transition-colors"
                      >
                        Acknowledge
                      </button>
                    )}
                    {alert.status !== 'Resolved' ? (
                      <button
                        onClick={() => handleStatusChange(alert, 'Resolved')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors"
                      >
                        <Check className="w-3.5 h-3.5" /> Resolve
                      </button>
                    ) : (
                      <button
                        onClick={() => handleStatusChange(alert, 'Active')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-50 transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Reopen
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
