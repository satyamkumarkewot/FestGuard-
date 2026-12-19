import Alert from '../models/Alert.js';
import { runCrisisScan } from '../services/crisisEngine.js';

export async function listAlerts(req, res, next) {
  try {
    const { severity, status, type } = req.query;
    const filter = {};
    if (severity && severity !== 'All') filter.severity = severity;
    if (status && status !== 'All') {
      if (status === 'Open') filter.status = { $in: ['Active', 'Acknowledged'] };
      else filter.status = status;
    }
    if (type && type !== 'All') filter.type = type;

    const alerts = await Alert.find(filter).sort({ lastSeenAt: -1 }).lean();
    const severityRank = { Critical: 0, Warning: 1, Informational: 2 };
    const statusRank = { Active: 0, Acknowledged: 1, Resolved: 2 };
    alerts.sort((a, b) => {
      const sr = (statusRank[a.status] ?? 9) - (statusRank[b.status] ?? 9);
      if (sr !== 0) return sr;
      return (severityRank[a.severity] ?? 9) - (severityRank[b.severity] ?? 9);
    });

    const all = await Alert.find().lean();
    const openAlerts = all.filter((a) => a.status !== 'Resolved');

    res.json({
      counts: {
        open: openAlerts.length,
        critical: openAlerts.filter((a) => a.severity === 'Critical').length,
        warning: openAlerts.filter((a) => a.severity === 'Warning').length,
        informational: openAlerts.filter((a) => a.severity === 'Informational').length,
        resolved: all.filter((a) => a.status === 'Resolved').length,
      },
      items: alerts,
    });
  } catch (err) {
    next(err);
  }
}

export async function triggerScan(req, res, next) {
  try {
    const result = await runCrisisScan();
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function updateAlertStatus(req, res, next) {
  try {
    const { status, resolutionNote } = req.body;
    if (!['Active', 'Acknowledged', 'Resolved'].includes(status)) {
      return res.status(400).json({ message: 'Invalid alert status.' });
    }
    const alert = await Alert.findById(req.params.id);
    if (!alert) return res.status(404).json({ message: 'Alert not found.' });

    alert.status = status;
    if (status === 'Acknowledged') alert.acknowledgedAt = new Date();
    if (status === 'Resolved') {
      alert.resolvedAt = new Date();
      alert.resolutionNote = resolutionNote || 'Manually marked resolved by administrator.';
    } else if (status === 'Active') {
      alert.resolvedAt = null;
    }
    await alert.save();
    res.json(alert);
  } catch (err) {
    next(err);
  }
}
