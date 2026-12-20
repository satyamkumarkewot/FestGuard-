import Alert from '../models/Alert.js';
import ChangeLog from '../models/ChangeLog.js';
import Disruption from '../models/Disruption.js';
import Event from '../models/Event.js';
import Expense from '../models/Expense.js';
import Recommendation from '../models/Recommendation.js';
import Resource from '../models/Resource.js';
import ScheduleRevision from '../models/ScheduleRevision.js';
import Venue from '../models/Venue.js';
import Volunteer from '../models/Volunteer.js';
import { analyzeResources, analyzeVolunteers, getOrCreateSettings } from './crisisEngine.js';
import { getEffectiveBudget, getEventCost, validateScheduleState } from './constraintValidator.js';
import { computeScoreFromState } from './scoringEngine.js';

export async function buildDashboardSummary() {
  const [
    settings,
    events,
    expenses,
    volunteers,
    resources,
    venues,
    alerts,
    recommendations,
    disruptions,
    changeLogs,
    revisions,
  ] = await Promise.all([
    getOrCreateSettings(),
    Event.find().populate('assignedVolunteers', 'name code role availability').lean(),
    Expense.find().populate('event', 'code title type').sort({ createdAt: -1 }).lean(),
    Volunteer.find().lean(),
    Resource.find().lean(),
    Venue.find().sort({ code: 1 }).lean(),
    Alert.find().sort({ detectedAt: -1 }).lean(),
    Recommendation.find({ status: { $in: ['New', 'Accepted'] } }).sort({ createdAt: -1 }).limit(5).lean(),
    Disruption.find().sort({ updateNumber: 1 }).lean(),
    ChangeLog.find().sort({ updateNumber: -1, createdAt: -1 }).limit(10).lean(),
    ScheduleRevision.find().sort({ updateNumber: 1 }).lean(),
  ]);

  const initialBudget = Number(settings.initialBudget) || 500000;
  const revisedBudget = getEffectiveBudget(settings);
  const totalBudget = revisedBudget;

  const totalLoggedExpenses = expenses.reduce((s, e) => s + (Number(e.actualAmount) || 0), 0);
  const standaloneExpenses = expenses
    .filter((e) => !e.event)
    .reduce((s, e) => s + (Number(e.actualAmount) || 0), 0);
  const totalPlannedExpenses = expenses.reduce((s, e) => s + (Number(e.plannedAmount) || 0), 0);
  const scheduleSpending = events
    .filter((e) => e.status !== 'Cancelled')
    .reduce((s, e) => s + getEventCost(e), 0);

  // Include both active schedule operating costs AND any standalone overhead expenses so
  // Expense CRUD on Budget Page and Disruption Cuts on Crisis Planner stay in perfect sync!
  const totalExpenses = (scheduleSpending > 0 ? scheduleSpending : 0) + standaloneExpenses || totalLoggedExpenses;
  const remainingBudget = revisedBudget - totalExpenses;
  const budgetUtilizationPct = revisedBudget > 0 ? Math.round((totalExpenses / revisedBudget) * 1000) / 10 : 0;

  const activeAlerts = alerts.filter((a) => a.status === 'Active' || a.status === 'Acknowledged');
  const severityRank = { Critical: 0, Warning: 1, Informational: 2 };
  activeAlerts.sort((a, b) => (severityRank[a.severity] ?? 9) - (severityRank[b.severity] ?? 9));

  // Budget by Event Type (planned vs actual/operating)
  const typeBuckets = {
    Technical: { type: 'Technical', plannedBudget: 0, actualExpense: 0, eventCount: 0 },
    Cultural: { type: 'Cultural', plannedBudget: 0, actualExpense: 0, eventCount: 0 },
    Sports: { type: 'Sports', plannedBudget: 0, actualExpense: 0, eventCount: 0 },
  };
  for (const ev of events) {
    if (typeBuckets[ev.type]) {
      typeBuckets[ev.type].plannedBudget += Number(ev.plannedBudget) || 0;
      if (ev.status !== 'Cancelled') {
        typeBuckets[ev.type].actualExpense += getEventCost(ev);
      }
      typeBuckets[ev.type].eventCount += 1;
    }
  }
  const budgetByType = Object.values(typeBuckets);

  // Expenses by Category (preserved for existing chart)
  const catMap = new Map();
  for (const exp of expenses) {
    const cur = catMap.get(exp.category) || { category: exp.category, planned: 0, actual: 0 };
    cur.planned += Number(exp.plannedAmount) || 0;
    cur.actual += Number(exp.actualAmount) || 0;
    catMap.set(exp.category, cur);
  }
  const budgetByCategory = Array.from(catMap.values()).sort((a, b) => b.actual - a.actual);

  // Event Status Distribution
  const statusCounts = new Map();
  for (const ev of events) {
    statusCounts.set(ev.status, (statusCounts.get(ev.status) || 0) + 1);
  }
  const eventStatusDistribution = Array.from(statusCounts.entries()).map(([name, value]) => ({
    name,
    value,
  }));

  // Volunteer assignment counts (assigned to >=1 non-cancelled event vs unassigned)
  const assignedVolIds = new Set();
  for (const ev of events) {
    if (ev.status === 'Cancelled') continue;
    for (const v of ev.assignedVolunteers || []) {
      assignedVolIds.add(String(v._id || v));
    }
  }
  const assignedVolunteersCount = assignedVolIds.size;
  const unassignedVolunteersCount = Math.max(0, volunteers.length - assignedVolunteersCount);

  // Venue counts
  const availableVenues = venues.filter((v) => v.status === 'Available').length;
  const closedVenues = venues.filter((v) => v.status === 'Closed').length;

  // Live volunteer/resource analysis
  const volAnalysis = analyzeVolunteers(volunteers, events);
  const resAnalysis = analyzeResources(resources, events);
  const volunteersWithConflicts = volunteers.filter((v) => {
    const info = volAnalysis.get(String(v._id));
    return info && (info.conflicts.length > 0 || info.unavailableAssigned || info.overloaded);
  }).length;
  const doubleBookedResources = resources.filter((r) => resAnalysis.get(String(r._id))?.hasDoubleBooking).length;

  // Daily Spend Timeline
  const dateMap = new Map();
  for (const exp of expenses) {
    const d = exp.expenseDate;
    dateMap.set(d, (dateMap.get(d) || 0) + (Number(exp.actualAmount) || 0));
  }
  const spendTimeline = Array.from(dateMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .reduce((acc, [date, daily]) => {
      const prev = acc.length ? acc[acc.length - 1].cumulative : 0;
      acc.push({ date, daily, cumulative: prev + daily });
      return acc;
    }, []);

  // Live Constraint Validation & 100-point Case Scoring
  const validation = validateScheduleState({ settings, venues, volunteers, events });
  const score = computeScoreFromState({
    settings,
    venues,
    volunteers,
    events,
    disruptions,
    changeLogs,
    revisions,
  });

  const rescheduledEvents = events.filter((e) => e.status === 'Rescheduled' || e.wasRescheduled).length;
  const cancelledEvents = events.filter((e) => e.status === 'Cancelled').length;
  const completedEvents = events.filter((e) => e.status === 'Completed').length;

  return {
    festival: {
      name: settings.name,
      edition: settings.edition,
      startDate: settings.startDate,
      endDate: settings.endDate,
      targetAttendees: Number(settings.targetAttendees) || 5000,
      initialBudget,
      revisedBudget,
      currentUpdateNumber: Number(settings.currentUpdateNumber) || 0,
      lowBudgetWarningPct: settings.lowBudgetWarningPct,
      lowBudgetCriticalPct: settings.lowBudgetCriticalPct,
    },
    kpis: {
      // Required Official Dashboard Metrics
      totalEvents: events.length,
      completedEvents,
      validCompletedEvents: validation.validCompletedEvents,
      rescheduledEvents,
      cancelledEvents,
      totalVenues: venues.length,
      availableVenues,
      closedVenues,
      totalVolunteers: volunteers.length,
      assignedVolunteers: assignedVolunteersCount,
      unassignedVolunteers: unassignedVolunteersCount,
      availableVolunteers: volunteers.filter((v) => v.availability === 'Available').length,
      totalBudget,
      initialBudget,
      revisedBudget,
      totalExpenses,
      totalSpending: totalExpenses,
      totalLoggedExpenses,
      totalPlannedExpenses,
      remainingBudget,
      remainingFunds: remainingBudget,
      budgetUtilizationPct,
      // Additional operational KPIs
      eventsByType: {
        Technical: typeBuckets.Technical.eventCount,
        Cultural: typeBuckets.Cultural.eventCount,
        Sports: typeBuckets.Sports.eventCount,
      },
      volunteersWithConflicts,
      totalResources: resources.length,
      doubleBookedResources,
      activeAlerts: activeAlerts.length,
      criticalAlerts: activeAlerts.filter((a) => a.severity === 'Critical').length,
      warningAlerts: activeAlerts.filter((a) => a.severity === 'Warning').length,
      infoAlerts: activeAlerts.filter((a) => a.severity === 'Informational').length,
      disruptionsProcessed: disruptions.length,
      totalAttendees: Number(settings.targetAttendees) || 5000,
    },
    score: {
      totalScore: score.totalScore,
      maxScore: score.maxScore,
      grade: score.grade,
      isFeasibleSchedule: score.isFeasibleSchedule,
      breakdown: score.breakdown,
    },
    validation: {
      isValid: validation.isValid,
      totalHardViolations: validation.totalHardViolations,
      checks: validation.checks,
    },
    charts: {
      budgetByType,
      budgetByCategory,
      eventStatusDistribution,
      spendTimeline,
    },
    recentAlerts: activeAlerts.slice(0, 6),
    recentExpenses: expenses.slice(0, 6),
    recentChanges: changeLogs.slice(0, 6),
    topRecommendations: recommendations,
  };
}
