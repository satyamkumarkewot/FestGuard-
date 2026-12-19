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
    if (settings.lowBudgetWarningPct >= settings.lowBudgetCriticalPct) {
      return res.status(400).json({ message: 'Warning threshold must be lower than Critical threshold.' });
    }
    await settings.save();
    await runCrisisScan();
    res.json(settings);
  } catch (err) {
    next(err);
  }
}
