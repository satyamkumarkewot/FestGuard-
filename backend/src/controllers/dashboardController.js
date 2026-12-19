import { buildDashboardSummary } from '../services/dashboardService.js';

export async function getDashboardSummary(req, res, next) {
  try {
    const summary = await buildDashboardSummary();
    res.json(summary);
  } catch (err) {
    next(err);
  }
}
