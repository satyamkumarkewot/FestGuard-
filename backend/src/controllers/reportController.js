import Alert from '../models/Alert.js';
import Event from '../models/Event.js';
import Expense from '../models/Expense.js';
import Resource from '../models/Resource.js';
import Volunteer from '../models/Volunteer.js';
import { analyzeResources, analyzeVolunteers, getOrCreateSettings } from '../services/crisisEngine.js';

export async function getReportsOverview(req, res, next) {
  try {
    const [settings, events, expenses, volunteers, resources, alerts] = await Promise.all([
      getOrCreateSettings(),
      Event.find().sort({ code: 1 }).lean(),
      Expense.find().populate('event', 'code title type').lean(),
      Volunteer.find().sort({ code: 1 }).lean(),
      Resource.find().sort({ code: 1 }).lean(),
      Alert.find().sort({ detectedAt: -1 }).lean(),
    ]);

    const totalBudget = Number(settings.revisedBudget ?? settings.totalBudget) || 500000;
    const totalActual = expenses.reduce((s, e) => s + (Number(e.actualAmount) || 0), 0);
    const totalPlanned = expenses.reduce((s, e) => s + (Number(e.plannedAmount) || 0), 0);

    // Event-wise expenditure report
    const actualByEv = new Map();
    const plannedExpByEv = new Map();
    for (const exp of expenses) {
      if (!exp.event) continue;
      const id = String(exp.event._id || exp.event);
      actualByEv.set(id, (actualByEv.get(id) || 0) + (Number(exp.actualAmount) || 0));
      plannedExpByEv.set(id, (plannedExpByEv.get(id) || 0) + (Number(exp.plannedAmount) || 0));
    }

    const eventExpenditure = events.map((ev) => {
      const actual = actualByEv.get(String(ev._id)) || 0;
      const plannedItems = plannedExpByEv.get(String(ev._id)) || 0;
      const cap = Number(ev.plannedBudget) || 0;
      return {
        code: ev.code,
        title: ev.title,
        type: ev.type,
        status: ev.status,
        plannedBudget: cap,
        plannedExpenses: plannedItems,
        actualExpense: actual,
        variance: actual - cap,
        utilizationPct: cap > 0 ? Math.round((actual / cap) * 1000) / 10 : 0,
      };
    });

    // Category budget utilization
    const catMap = new Map();
    for (const exp of expenses) {
      const entry = catMap.get(exp.category) || { category: exp.category, planned: 0, actual: 0, count: 0 };
      entry.planned += Number(exp.plannedAmount) || 0;
      entry.actual += Number(exp.actualAmount) || 0;
      entry.count += 1;
      catMap.set(exp.category, entry);
    }
    const categoryBreakdown = Array.from(catMap.values())
      .map((c) => ({
        ...c,
        variance: c.actual - c.planned,
        sharePct: totalActual > 0 ? Math.round((c.actual / totalActual) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.actual - a.actual);

    // Volunteer allocation report
    const volAnalysis = analyzeVolunteers(volunteers, events);
    const volunteerAllocation = volunteers.map((v) => {
      const w = volAnalysis.get(String(v._id));
      return {
        code: v.code,
        name: v.name,
        department: v.department,
        role: v.role,
        availability: v.availability,
        assignedEvents: w?.assignedCount || 0,
        totalHours: w?.totalHours || 0,
        maxHours: v.maxHours,
        utilizationPct: w?.utilizationPct || 0,
        conflictsCount: (w?.conflicts?.length || 0) + (w?.unavailableAssigned ? 1 : 0),
        overloaded: Boolean(w?.overloaded),
      };
    });

    // Resource utilization report
    const resAnalysis = analyzeResources(resources, events);
    const resourceUtilization = resources.map((r) => {
      const u = resAnalysis.get(String(r._id));
      return {
        code: r.code,
        name: r.name,
        category: r.category,
        totalQuantity: r.totalQuantity,
        unit: r.unit,
        condition: r.condition,
        eventsUsing: u?.totalEventsUsing || 0,
        peakConcurrent: u?.peakConcurrent || 0,
        peakDate: u?.peakDate || '-',
        shortage: u?.shortage || 0,
        peakUtilizationPct: u?.peakUtilizationPct || 0,
        hasDoubleBooking: Boolean(u?.hasDoubleBooking),
      };
    });

    // Crisis history breakdown
    const crisisByTypeMap = new Map();
    for (const a of alerts) {
      const cur = crisisByTypeMap.get(a.type) || { type: a.type, active: 0, resolved: 0, total: 0 };
      cur.total += 1;
      if (a.status === 'Resolved') cur.resolved += 1;
      else cur.active += 1;
      crisisByTypeMap.set(a.type, cur);
    }

    res.json({
      generatedAt: new Date().toISOString(),
      budgetSummary: {
        festivalName: settings.name,
        totalBudget,
        totalPlanned,
        totalActual,
        remainingBudget: totalBudget - totalActual,
        utilizationPct: totalBudget > 0 ? Math.round((totalActual / totalBudget) * 1000) / 10 : 0,
      },
      categoryBreakdown,
      eventExpenditure,
      volunteerAllocation,
      resourceUtilization,
      crisisSummary: Array.from(crisisByTypeMap.values()),
      crisisHistory: alerts,
    });
  } catch (err) {
    next(err);
  }
}
