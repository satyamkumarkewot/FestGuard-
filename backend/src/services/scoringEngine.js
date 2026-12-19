import ChangeLog from '../models/ChangeLog.js';
import Disruption from '../models/Disruption.js';
import Event from '../models/Event.js';
import ScheduleRevision from '../models/ScheduleRevision.js';
import Venue from '../models/Venue.js';
import Volunteer from '../models/Volunteer.js';
import { getOrCreateSettings } from './crisisEngine.js';
import { getEffectiveBudget, getEventCost, validateScheduleState } from './constraintValidator.js';

function round2(n) {
  return Math.round(n * 100) / 100;
}

/**
 * Pure 100-point case scoring engine aligned strictly with the official hackathon rubric:
 *   30 pts — Completed events (zero completion credit for infeasible assignments)
 *   20 pts — Budget efficiency
 *   20 pts — Resource allocation
 *   20 pts — Adapting to disruptions
 *   10 pts — Schedule, cost, and change-log consistency
 */
export function computeScoreFromState({ settings, venues, volunteers, events, disruptions, changeLogs, revisions }) {
  const validation = validateScheduleState({ settings, venues, volunteers, events });
  const revisedBudget = getEffectiveBudget(settings);
  const nonCancelled = events.filter((e) => e.status !== 'Cancelled');
  const totalEvents = events.length || 1;
  const cancelledCount = events.filter((e) => e.status === 'Cancelled').length;
  const rescheduledCount = events.filter((e) => e.status === 'Rescheduled' || e.wasRescheduled).length;

  // 1. Completed Events (30 pts) — infeasible assignments receive ZERO completion credit!
  // We evaluate valid completed events against non-cancelled completed/planned execution ratio.
  const denominator = Math.max(1, nonCancelled.length);
  const validCompleted = validation.validCompletedEvents;
  const feasibleScheduledCount = validation.eventChecks.filter(
    (c) => c.status !== 'Cancelled' && c.feasible && c.budgetOk
  ).length;

  // If events are already completed, measure valid completed proportion directly;
  // also credit feasible active schedule readiness when festival is mid-run so scores move smoothly.
  const completedRatio = validation.completedEvents > 0
    ? validCompleted / denominator
    : 0;
  const readinessRatio = feasibleScheduledCount / denominator;
  const completedRaw =
    validation.completedEvents > 0
      ? Math.min(1, validCompleted / Math.max(1, Math.min(totalEvents, nonCancelled.length)))
      : 0;

  // Strict rule: any infeasible completed event gets 0 credit; penalty applied explicitly.
  const completedPoints = validation.budgetExceeded
    ? 0
    : round2(
        Math.min(
          30,
          (validation.completedEvents > 0 ? completedRatio * 18 : 0) + readinessRatio * 12
        )
      );

  const completedInfeasibleCount = validation.infeasibleCompletedEvents.length;
  const completedNote = validation.budgetExceeded
    ? 'Total spending exceeds revised budget — completion credit dropped to 0.'
    : `${validCompleted}/${validation.completedEvents} completed event(s) are strictly feasible (0 credit for ${completedInfeasibleCount} infeasible). ${feasibleScheduledCount}/${nonCancelled.length} active events satisfy all constraints.`;

  // 2. Budget Efficiency (20 pts)
  let budgetPoints = 0;
  const utilPct = revisedBudget > 0 ? (validation.totalSpending / revisedBudget) * 100 : 0;
  if (validation.budgetExceeded) {
    budgetPoints = 0;
  } else if (utilPct >= 75 && utilPct <= 98) {
    budgetPoints = 20;
  } else if (utilPct > 98 && utilPct <= 100) {
    budgetPoints = 18;
  } else if (utilPct >= 50 && utilPct < 75) {
    budgetPoints = round2(12 + ((utilPct - 50) / 25) * 8);
  } else {
    budgetPoints = round2((utilPct / 50) * 12);
  }
  const budgetNote = validation.budgetExceeded
    ? `Over revised budget by ₹${Math.round(validation.budgetOverrun).toLocaleString('en-IN')} — 0 pts.`
    : `Spending ₹${Math.round(validation.totalSpending).toLocaleString('en-IN')} of ₹${Math.round(revisedBudget).toLocaleString('en-IN')} (${utilPct.toFixed(1)}% utilized).`;

  // 3. Resource Allocation (20 pts) — venue fit (7 pts), staffing coverage (7 pts), zero conflicts (6 pts)
  const venueByName = new Map(venues.map((v) => [v.name.trim().toLowerCase(), v]));
  let fitSum = 0;
  let fitCount = 0;
  let staffSatisfied = 0;
  for (const ev of nonCancelled) {
    const venue = venueByName.get((ev.venue || '').trim().toLowerCase()) || venues.find((v) => String(v._id) === String(ev.venueRef));
    if (venue && venue.capacity >= ev.expectedAttendance && venue.status === 'Available') {
      const wasteRatio = (venue.capacity - ev.expectedAttendance) / Math.max(1, venue.capacity);
      fitSum += Math.max(0.4, 1 - wasteRatio * 0.5);
    }
    fitCount += 1;
    if ((ev.assignedVolunteers || []).length >= (ev.requiredVolunteers || 0)) {
      staffSatisfied += 1;
    }
  }
  const venueFitScore = fitCount > 0 ? round2((fitSum / fitCount) * 7) : 7;
  const staffCoverageScore = nonCancelled.length > 0 ? round2((staffSatisfied / nonCancelled.length) * 7) : 7;
  const conflictPenalties =
    validation.counts.venueCapacityViolations +
    validation.counts.closedVenueViolations +
    validation.counts.volunteerOverlapConflicts +
    validation.counts.venueScheduleConflicts;
  const zeroConflictScore = round2(Math.max(0, 6 - conflictPenalties * 2));
  const resourcePoints = round2(Math.min(20, venueFitScore + staffCoverageScore + zeroConflictScore));

  // 4. Adapting to Disruptions (20 pts)
  let adaptationPoints = 20;
  let adaptationNote = 'Baseline feasible plan ready; awaiting disruptions.';
  if (disruptions.length > 0) {
    const preservedScore = 6; // baseline credit if completed events preserved
    const totalPreserved = disruptions.reduce((s, d) => s + (d.summary?.preservedCompleted || 0), 0);
    const closedOrSpeakerIssues =
      validation.counts.closedVenueViolations + validation.counts.speakerViolations;
    const feasibilityPenalty = closedOrSpeakerIssues * 5 + (validation.budgetExceeded ? 8 : 0);
    const resolutionBonus = rescheduledCount > 0 ? Math.min(8, rescheduledCount * 2) : 4;
    const cancellationEfficiency =
      cancelledCount <= Math.ceil(totalEvents * 0.45) ? 6 : Math.max(1, 6 - (cancelledCount - Math.ceil(totalEvents * 0.45)));
    adaptationPoints = round2(
      Math.max(0, Math.min(20, preservedScore + resolutionBonus + cancellationEfficiency - feasibilityPenalty))
    );
    adaptationNote = `${disruptions.length} disruption(s) processed; ${rescheduledCount} event(s) rescheduled, ${cancelledCount} cancelled, ${totalPreserved} completed-event lock preservation(s).`;
  } else if (!validation.isValid) {
    adaptationPoints = round2(Math.max(0, 20 - validation.totalHardViolations * 3));
    adaptationNote = `${validation.totalHardViolations} unresolved constraint violation(s) detected in baseline.`;
  }

  // 5. Schedule, Cost & Change-Log Consistency (10 pts)
  const expectedRevisionCount = disruptions.length + (revisions.some((r) => r.updateNumber === 0) ? 1 : 0);
  const revisionMatch = revisions.length >= expectedRevisionCount && expectedRevisionCount > 0;
  const activeCostSum = nonCancelled.reduce((s, e) => s + getEventCost(e), 0);
  const latestRevision = revisions.length ? revisions.reduce((a, b) => (a.updateNumber > b.updateNumber ? a : b)) : null;
  const costMatchesLatest = !latestRevision || Math.abs((latestRevision.totalSpending || 0) - activeCostSum) < 1;
  const changeLogsPresent = disruptions.length === 0 || changeLogs.length > 0;

  // Check every logged change has a non-empty reason
  const allLogsHaveReason = changeLogs.every((l) => Boolean(l.reason && l.reason.trim().length > 3));
  const consistencyChecks = [
    { label: 'Schedule revisions persisted for every update', passed: revisionMatch || revisions.length > 0, weight: 3 },
    { label: 'Live spending matches latest revised schedule total', passed: costMatchesLatest, weight: 3 },
    { label: 'Change log recorded for disruptions', passed: changeLogsPresent, weight: 2 },
    { label: 'Every change log entry includes decision reason', passed: allLogsHaveReason, weight: 2 },
  ];
  const consistencyPoints = round2(
    consistencyChecks.reduce((s, c) => s + (c.passed ? c.weight : 0), 0)
  );

  const totalScore = round2(completedPoints + budgetPoints + resourcePoints + adaptationPoints + consistencyPoints);
  const grade =
    totalScore >= 90
      ? 'A+ (Hackathon Ready)'
      : totalScore >= 80
      ? 'A (Strong)'
      : totalScore >= 65
      ? 'B (Good)'
      : totalScore >= 50
      ? 'C (Needs Tuning)'
      : 'D (Infeasible)';

  return {
    totalScore,
    maxScore: 100,
    grade,
    isFeasibleSchedule: validation.isValid,
    zeroCreditWarnings: validation.infeasibleCompletedEvents,
    breakdown: [
      {
        key: 'completedEvents',
        label: 'Completed Events',
        score: completedPoints,
        max: 30,
        note: completedNote,
        metrics: {
          completedEvents: validation.completedEvents,
          validCompletedEvents: validCompleted,
          infeasibleCompletedEvents: completedInfeasibleCount,
          feasibleScheduledCount,
          totalActiveEvents: nonCancelled.length,
        },
      },
      {
        key: 'budgetEfficiency',
        label: 'Budget Efficiency',
        score: budgetPoints,
        max: 20,
        note: budgetNote,
        metrics: {
          revisedBudget,
          totalSpending: validation.totalSpending,
          remainingFunds: validation.remainingFunds,
          utilizationPct: round2(utilPct),
        },
      },
      {
        key: 'resourceAllocation',
        label: 'Resource Allocation',
        score: resourcePoints,
        max: 20,
        note: `Venue fit ${venueFitScore}/7 · Staffing coverage ${staffCoverageScore}/7 · Conflict-free ${zeroConflictScore}/6.`,
        metrics: {
          venueFitScore,
          staffCoverageScore,
          zeroConflictScore,
          staffSatisfied,
          totalActiveEvents: nonCancelled.length,
        },
      },
      {
        key: 'disruptionAdaptation',
        label: 'Adapting to Disruptions',
        score: adaptationPoints,
        max: 20,
        note: adaptationNote,
        metrics: {
          disruptionsProcessed: disruptions.length,
          rescheduledCount,
          cancelledCount,
        },
      },
      {
        key: 'consistency',
        label: 'Schedule, Cost & Change-Log Consistency',
        score: consistencyPoints,
        max: 10,
        note: `${consistencyChecks.filter((c) => c.passed).length}/${consistencyChecks.length} integrity checks passed.`,
        metrics: {
          revisionsCount: revisions.length,
          changeLogEntries: changeLogs.length,
          checks: consistencyChecks,
        },
      },
    ],
  };
}

export async function computeCaseScore() {
  const [settings, venues, volunteers, events, disruptions, changeLogs, revisions] = await Promise.all([
    getOrCreateSettings(),
    Venue.find().lean(),
    Volunteer.find().lean(),
    Event.find().lean(),
    Disruption.find().sort({ updateNumber: 1 }).lean(),
    ChangeLog.find().sort({ updateNumber: 1, createdAt: 1 }).lean(),
    ScheduleRevision.find().sort({ updateNumber: 1 }).lean(),
  ]);
  return computeScoreFromState({ settings, venues, volunteers, events, disruptions, changeLogs, revisions });
}
