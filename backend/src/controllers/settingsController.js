import { getOrCreateSettings, runCrisisScan } from '../services/crisisEngine.js';

export async function getSettings(req, res, next) {
  try {
    const settings = await getOrCreateSettings();
    res.json(settings);
  } catch (err) {
    next(err);
  }
}

export async function updateSettings(req, res, next) {
  try {
    const settings = await getOrCreateSettings();
    const allowed = [
      'name',
      'edition',
      'totalBudget',
      'revisedBudget',
      'targetAttendees',
      'lowBudgetWarningPct',
      'lowBudgetCriticalPct',
      'maxVolunteerHoursPerDay',
      'maxEventsPerVolunteer',
      'startDate',
      'endDate',
    ];
    for (const key of allowed) {
      if (req.body[key] !== undefined) settings[key] = req.body[key];
    }
    // Keep totalBudget and revisedBudget strictly synchronized so Budget, Dashboard,
    // Constraint Validator, and Scoring always share one authoritative budget ceiling.
    if (req.body.revisedBudget !== undefined) {
      settings.revisedBudget = Math.max(0, Number(req.body.revisedBudget) || 0);
      settings.totalBudget = settings.revisedBudget;
    } else if (req.body.totalBudget !== undefined) {
      settings.totalBudget = Math.max(1, Number(req.body.totalBudget) || 1);
      settings.revisedBudget = settings.totalBudget;
    }
    if (Number(settings.lowBudgetWarningPct) >= Number(settings.lowBudgetCriticalPct)) {
      return res.status(400).json({ message: 'Warning threshold must be lower than Critical threshold.' });
    }
    await settings.save();
    await runCrisisScan();
    res.json(settings);
  } catch (err) {
    next(err);
  }
}
