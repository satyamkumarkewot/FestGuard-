import Alert from '../models/Alert.js';
import Event from '../models/Event.js';
import Expense from '../models/Expense.js';
import FestivalSettings from '../models/FestivalSettings.js';
import Resource from '../models/Resource.js';
import Venue from '../models/Venue.js';
import Volunteer from '../models/Volunteer.js';
import {
  computePeakConcurrentResourceUsage,
  eventDurationHours,
  eventsOverlap,
  formatINR,
  normalizeVenue,
} from '../utils/timeOverlap.js';

export async function getOrCreateSettings() {
  let settings = await FestivalSettings.findOne({ singletonKey: 'default' });
  if (!settings) {
    settings = await FestivalSettings.create({ singletonKey: 'default' });
  }
  return settings;
}

/**
 * Computes rich volunteer workload & conflict metadata in real time.
 */
export function analyzeVolunteers(volunteers, events) {
  const activeEvents = events.filter((e) => e.status !== 'Cancelled' && e.status !== 'Completed');
  const map = new Map();

  for (const vol of volunteers) {
    const id = String(vol._id);
    const assigned = events.filter(
      (e) =>
        e.status !== 'Cancelled' &&
        (e.assignedVolunteers || []).some((v) => String(v._id || v) === id)
    );
    const activeAssigned = activeEvents.filter((e) =>
      (e.assignedVolunteers || []).some((v) => String(v._id || v) === id)
    );

    const totalHours = assigned.reduce((sum, e) => sum + eventDurationHours(e), 0);
    const conflicts = [];

    for (let i = 0; i < activeAssigned.length; i++) {
      for (let j = i + 1; j < activeAssigned.length; j++) {
        if (eventsOverlap(activeAssigned[i], activeAssigned[j])) {
          conflicts.push({
            eventA: { id: String(activeAssigned[i]._id), code: activeAssigned[i].code, title: activeAssigned[i].title },
            eventB: { id: String(activeAssigned[j]._id), code: activeAssigned[j].code, title: activeAssigned[j].title },
            date: activeAssigned[i].date,
            window: `${activeAssigned[i].startTime}-${activeAssigned[i].endTime} overlaps ${activeAssigned[j].startTime}-${activeAssigned[j].endTime}`,
          });
        }
      }
    }

    const dayMismatch = activeAssigned.filter(
      (e) => Array.isArray(vol.availableDays) && vol.availableDays.length > 0 && !vol.availableDays.includes(e.date)
    );

    map.set(id, {
      assignedEvents: assigned.map((e) => ({
        _id: e._id,
        code: e.code,
        title: e.title,
        type: e.type,
        date: e.date,
        startTime: e.startTime,
        endTime: e.endTime,
        status: e.status,
        durationHours: eventDurationHours(e),
      })),
      assignedCount: assigned.length,
      totalHours: Math.round(totalHours * 10) / 10,
      utilizationPct: vol.maxHours > 0 ? Math.round((totalHours / vol.maxHours) * 100) : 0,
      overloaded: totalHours > (vol.maxHours || 12),
      unavailableAssigned: vol.availability === 'Unavailable' && activeAssigned.length > 0,
      conflicts,
      dayMismatches: dayMismatch.map((e) => ({ code: e.code, title: e.title, date: e.date })),
    });
  }

  return map;
}

/**
 * Computes live resource allocation, peak concurrent demand, double-bookings, and shortages.
 */
export function analyzeResources(resources, events) {
  const activeEvents = events.filter((e) => e.status !== 'Cancelled');
  const map = new Map();

  for (const res of resources) {
    const id = String(res._id);
    const allocations = [];
    for (const ev of activeEvents) {
      for (const alloc of ev.resourceAllocations || []) {
        const resId = String(alloc.resource?._id || alloc.resource);
        if (resId === id) {
          allocations.push({ event: ev, quantity: alloc.quantity });
        }
      }
    }

    const peak = computePeakConcurrentResourceUsage(allocations);
    const totalAllocatedSum = allocations.reduce((s, a) => s + a.quantity, 0);
    const availableNow = Math.max(0, res.totalQuantity - peak.peakQuantity);
    const shortage = Math.max(0, peak.peakQuantity - res.totalQuantity);
    const peakUtilizationPct =
      res.totalQuantity > 0 ? Math.round((peak.peakQuantity / res.totalQuantity) * 100) : peak.peakQuantity > 0 ? 100 : 0;

    map.set(id, {
      allocations: allocations.map((a) => ({
        eventId: a.event._id,
        eventCode: a.event.code,
        eventTitle: a.event.title,
        date: a.event.date,
        startTime: a.event.startTime,
        endTime: a.event.endTime,
        status: a.event.status,
        quantity: a.quantity,
      })),
      totalEventsUsing: allocations.length,
      totalAllocatedSum,
      peakConcurrent: peak.peakQuantity,
      peakDate: peak.peakDate,
      peakWindow: peak.peakWindow,
      peakEvents: peak.peakEvents,
      availableAtPeak: availableNow,
      shortage,
      peakUtilizationPct,
      hasDoubleBooking: shortage > 0,
      hasMaintenanceConflict: res.condition === 'Maintenance' && allocations.some((a) => a.event.status !== 'Completed'),
    });
  }

  return map;
}

/**
 * Full deterministic rule-based crisis scanner.
 * Upserts active alerts and resolves cleared ones while preserving history.
 */
export async function runCrisisScan() {
  const [settings, events, expenses, volunteers, resources, venues] = await Promise.all([
    getOrCreateSettings(),
    Event.find().lean(),
    Expense.find().lean(),
    Volunteer.find().lean(),
    Resource.find().lean(),
    Venue.find().lean(),
  ]);

  const detected = [];
  const initialBudget = Number(settings.initialBudget) || 500000;
  const totalBudget = Number(settings.revisedBudget ?? settings.totalBudget) || 500000;
  const totalActual = expenses.reduce((s, e) => s + (Number(e.actualAmount) || 0), 0);
  const standaloneActual = expenses
    .filter((e) => !e.event)
    .reduce((s, e) => s + (Number(e.actualAmount) || 0), 0);
  const scheduleSpending = events
    .filter((e) => e.status !== 'Cancelled')
    .reduce((s, e) => s + (Number(e.operatingCost) || Number(e.plannedBudget) || 0), 0);
  const effectiveSpend = scheduleSpending > 0 ? scheduleSpending + standaloneActual : totalActual;
  const totalPlanned = expenses.reduce((s, e) => s + (Number(e.plannedAmount) || 0), 0);
  const remainingBudget = totalBudget - effectiveSpend;
  const utilizationPct = totalBudget > 0 ? (effectiveSpend / totalBudget) * 100 : 0;

  if (totalBudget < initialBudget) {
    const cut = initialBudget - totalBudget;
    const pctCut = Math.round((cut / Math.max(1, initialBudget)) * 100);
    detected.push({
      fingerprint: 'budget:sponsor:reduction',
      type: 'Low Budget',
      severity: pctCut >= 25 ? 'Critical' : 'Warning',
      title: `Budget Reduced by ${pctCut}% (${formatINR(cut)} Cut)`,
      message: `Available festival budget dropped from ${formatINR(initialBudget)} to ${formatINR(totalBudget)} following sponsorship withdrawal/revision. Remaining funds: ${formatINR(remainingBudget)}.`,
      entityType: 'Budget',
      entityIds: ['festival-budget'],
      metrics: { initialBudget, revisedBudget: totalBudget, reductionAmount: cut, reductionPct: pctCut, remainingBudget },
    });
  }

  // 1. Overall Festival Budget Rules
  if (effectiveSpend > totalBudget) {
    detected.push({
      fingerprint: 'budget:overall:overrun',
      type: 'Budget Overrun',
      severity: 'Critical',
      title: 'Overall Festival Budget Exceeded',
      message: `Total spending (${formatINR(effectiveSpend)}) exceeds the revised budget (${formatINR(totalBudget)}) by ${formatINR(effectiveSpend - totalBudget)} (${utilizationPct.toFixed(1)}% utilized).`,
      entityType: 'Budget',
      entityIds: ['festival-budget'],
      metrics: { totalBudget, totalActual: effectiveSpend, overrun: effectiveSpend - totalBudget, utilizationPct: Number(utilizationPct.toFixed(1)) },
    });
  } else if (utilizationPct >= settings.lowBudgetCriticalPct) {
    detected.push({
      fingerprint: 'budget:overall:critical-low',
      type: 'Low Budget',
      severity: 'Critical',
      title: 'Critically Low Remaining Budget',
      message: `Only ${formatINR(remainingBudget)} remains (${utilizationPct.toFixed(1)}% utilized), crossing the ${settings.lowBudgetCriticalPct}% critical threshold.`,
      entityType: 'Budget',
      entityIds: ['festival-budget'],
      metrics: { totalBudget, totalActual: effectiveSpend, remainingBudget, utilizationPct: Number(utilizationPct.toFixed(1)) },
    });
  } else if (utilizationPct >= settings.lowBudgetWarningPct) {
    detected.push({
      fingerprint: 'budget:overall:warning-low',
      type: 'Low Budget',
      severity: 'Warning',
      title: 'Low Remaining Budget Warning',
      message: `Festival budget utilization reached ${utilizationPct.toFixed(1)}% (${formatINR(effectiveSpend)} spent). Remaining buffer is ${formatINR(remainingBudget)}.`,
      entityType: 'Budget',
      entityIds: ['festival-budget'],
      metrics: { totalBudget, totalActual: effectiveSpend, remainingBudget, utilizationPct: Number(utilizationPct.toFixed(1)) },
    });
  }

  if (totalPlanned > totalBudget && totalActual <= totalBudget) {
    detected.push({
      fingerprint: 'budget:planned:projected-overrun',
      type: 'Budget Overrun',
      severity: 'Warning',
      title: 'Projected Overspend from Planned Expenses',
      message: `Sum of planned expense items (${formatINR(totalPlanned)}) exceeds total budget (${formatINR(totalBudget)}) by ${formatINR(totalPlanned - totalBudget)}.`,
      entityType: 'Budget',
      entityIds: ['festival-budget'],
      metrics: { totalBudget, totalPlanned, projectedOverrun: totalPlanned - totalBudget },
    });
  }

  // Overdue expenses notice
  const overdueExpenses = expenses.filter((e) => e.paymentStatus === 'Overdue');
  if (overdueExpenses.length > 0) {
    const overdueSum = overdueExpenses.reduce((s, e) => s + (Number(e.actualAmount) || 0), 0);
    detected.push({
      fingerprint: 'budget:expenses:overdue',
      type: 'Low Budget',
      severity: 'Informational',
      title: `${overdueExpenses.length} Overdue Vendor Payment${overdueExpenses.length > 1 ? 's' : ''}`,
      message: `Payments totaling ${formatINR(overdueSum)} are marked overdue (${overdueExpenses.map((e) => e.title).slice(0, 3).join(', ')}).`,
      entityType: 'Budget',
      entityIds: overdueExpenses.map((e) => String(e._id)),
      metrics: { count: overdueExpenses.length, overdueSum },
    });
  }

  // 2. Per-Event Expense Overrun & Near-Cap Warnings
  const actualByEvent = new Map();
  for (const exp of expenses) {
    if (!exp.event) continue;
    const key = String(exp.event);
    actualByEvent.set(key, (actualByEvent.get(key) || 0) + (Number(exp.actualAmount) || 0));
  }

  const activeEvents = events.filter((e) => e.status !== 'Cancelled');
  for (const ev of activeEvents) {
    const evId = String(ev._id);
    const spent = actualByEvent.get(evId) || 0;
    const cap = Number(ev.plannedBudget) || 0;

    if (cap > 0 && spent > cap) {
      const overrun = spent - cap;
      const pct = (spent / cap) * 100;
      detected.push({
        fingerprint: `event:budget-overrun:${evId}`,
        type: 'Budget Overrun',
        severity: pct >= 115 || overrun >= 8000 ? 'Critical' : 'Warning',
        title: `Budget Overrun: ${ev.code} ${ev.title}`,
        message: `${ev.title} spent ${formatINR(spent)} against a planned budget of ${formatINR(cap)} (over by ${formatINR(overrun)}, ${pct.toFixed(0)}%).`,
        entityType: 'Event',
        entityIds: [evId],
        metrics: { eventCode: ev.code, eventTitle: ev.title, spent, plannedBudget: cap, overrun, pct: Number(pct.toFixed(1)) },
      });
    } else if (cap > 0 && spent >= cap * 0.9 && ev.status !== 'Completed') {
      detected.push({
        fingerprint: `event:budget-nearcap:${evId}`,
        type: 'Low Budget',
        severity: 'Informational',
        title: `Near Budget Limit: ${ev.code} ${ev.title}`,
        message: `${ev.title} has used ${((spent / cap) * 100).toFixed(0)}% of its ${formatINR(cap)} budget (${formatINR(cap - spent)} left).`,
        entityType: 'Event',
        entityIds: [evId],
        metrics: { eventCode: ev.code, spent, plannedBudget: cap, remaining: cap - spent },
      });
    }

    // 3. Volunteer Shortage
    const assignedCount = (ev.assignedVolunteers || []).length;
    const reqCount = Number(ev.requiredVolunteers) || 0;
    if (ev.status !== 'Completed' && assignedCount < reqCount) {
      const gap = reqCount - assignedCount;
      detected.push({
        fingerprint: `event:volunteer-shortage:${evId}`,
        type: 'Volunteer Shortage',
        severity: gap >= 2 || ev.priority === 'Critical' ? 'Critical' : 'Warning',
        title: `Volunteer Shortage: ${ev.code} ${ev.title}`,
        message: `${ev.title} needs ${reqCount} volunteer${reqCount > 1 ? 's' : ''} on ${ev.date} (${ev.startTime}-${ev.endTime}) but only has ${assignedCount} assigned (short by ${gap}).`,
        entityType: 'Event',
        entityIds: [evId],
        metrics: { eventCode: ev.code, eventTitle: ev.title, assignedCount, requiredVolunteers: reqCount, gap, date: ev.date },
      });
    }
  }

  // 4. Volunteer Allocation Conflicts & Workload
  const volAnalysis = analyzeVolunteers(volunteers, events);
  for (const vol of volunteers) {
    const info = volAnalysis.get(String(vol._id));
    if (!info) continue;

    for (const conflict of info.conflicts) {
      const pairKey = [conflict.eventA.id, conflict.eventB.id].sort().join(':');
      detected.push({
        fingerprint: `volunteer:conflict:${vol._id}:${pairKey}`,
        type: 'Volunteer Conflict',
        severity: 'Critical',
        title: `Volunteer Double-Booked: ${vol.name}`,
        message: `${vol.name} (${vol.code}) is assigned to overlapping events ${conflict.eventA.code} (${conflict.eventA.title}) and ${conflict.eventB.code} (${conflict.eventB.title}) on ${conflict.date} (${conflict.window}).`,
        entityType: 'Volunteer',
        entityIds: [String(vol._id), conflict.eventA.id, conflict.eventB.id],
        metrics: { volunteerName: vol.name, volunteerCode: vol.code, ...conflict },
      });
    }

    if (info.unavailableAssigned) {
      detected.push({
        fingerprint: `volunteer:unavailable:${vol._id}`,
        type: 'Volunteer Conflict',
        severity: 'Warning',
        title: `Unavailable Volunteer Assigned: ${vol.name}`,
        message: `${vol.name} (${vol.code}) is marked Unavailable but remains assigned to active/planned event(s): ${info.assignedEvents.filter((e) => e.status !== 'Completed').map((e) => e.code).join(', ')}.`,
        entityType: 'Volunteer',
        entityIds: [String(vol._id)],
        metrics: { volunteerName: vol.name, assignedCount: info.assignedCount },
      });
    }

    if (info.overloaded) {
      detected.push({
        fingerprint: `volunteer:overload:${vol._id}`,
        type: 'Volunteer Conflict',
        severity: 'Warning',
        title: `Volunteer Workload Exceeded: ${vol.name}`,
        message: `${vol.name} (${vol.code}) is scheduled for ${info.totalHours}h across ${info.assignedCount} events, exceeding their ${vol.maxHours}h limit (${info.utilizationPct}%).`,
        entityType: 'Volunteer',
        entityIds: [String(vol._id)],
        metrics: { volunteerName: vol.name, totalHours: info.totalHours, maxHours: vol.maxHours },
      });
    }
  }

  // 5. Resource Double Bookings & Shortages
  const resAnalysis = analyzeResources(resources, events);
  for (const res of resources) {
    const info = resAnalysis.get(String(res._id));
    if (!info) continue;

    if (info.hasDoubleBooking) {
      const eventNames = info.peakEvents.map((e) => `${e.code} (${e.quantity})`).join(', ');
      detected.push({
        fingerprint: `resource:double-book:${res._id}`,
        type: 'Resource Double Booking',
        severity: 'Critical',
        title: `Resource Double-Booked: ${res.name}`,
        message: `${res.name} (${res.code}) requires ${info.peakConcurrent} ${res.unit} concurrently on ${info.peakDate} at ${info.peakWindow}, exceeding stock of ${res.totalQuantity} ${res.unit} (short by ${info.shortage}). Overlapping: ${eventNames}.`,
        entityType: 'Resource',
        entityIds: [String(res._id), ...info.peakEvents.map((e) => e.id)],
        metrics: {
          resourceCode: res.code,
          resourceName: res.name,
          totalQuantity: res.totalQuantity,
          peakConcurrent: info.peakConcurrent,
          shortage: info.shortage,
          peakDate: info.peakDate,
          peakWindow: info.peakWindow,
          peakEvents: info.peakEvents,
        },
      });
    } else if (info.peakUtilizationPct >= 85 && info.totalEventsUsing > 0) {
      detected.push({
        fingerprint: `resource:near-shortage:${res._id}`,
        type: 'Resource Shortage',
        severity: 'Informational',
        title: `High Resource Demand: ${res.name}`,
        message: `${res.name} (${res.code}) reaches ${info.peakUtilizationPct}% peak utilization (${info.peakConcurrent}/${res.totalQuantity} ${res.unit}) on ${info.peakDate}. Little buffer remains.`,
        entityType: 'Resource',
        entityIds: [String(res._id)],
        metrics: { resourceCode: res.code, peakConcurrent: info.peakConcurrent, totalQuantity: res.totalQuantity, peakUtilizationPct: info.peakUtilizationPct },
      });
    }

    if (info.hasMaintenanceConflict) {
      detected.push({
        fingerprint: `resource:maintenance:${res._id}`,
        type: 'Resource Shortage',
        severity: 'Warning',
        title: `Resource Under Maintenance Assigned: ${res.name}`,
        message: `${res.name} (${res.code}) is marked for Maintenance but is allocated to upcoming event(s). Arrange repair or backup.`,
        entityType: 'Resource',
        entityIds: [String(res._id)],
        metrics: { resourceCode: res.code, condition: res.condition },
      });
    }
  }

  // 6. Event Venue Scheduling Conflicts
  const nonCompleted = events.filter((e) => e.status !== 'Cancelled' && e.status !== 'Completed');
  for (let i = 0; i < nonCompleted.length; i++) {
    for (let j = i + 1; j < nonCompleted.length; j++) {
      const a = nonCompleted[i];
      const b = nonCompleted[j];
      if (normalizeVenue(a.venue) === normalizeVenue(b.venue) && eventsOverlap(a, b)) {
        const pairKey = [String(a._id), String(b._id)].sort().join(':');
        detected.push({
          fingerprint: `schedule:venue-conflict:${pairKey}`,
          type: 'Schedule Conflict',
          severity: 'Critical',
          title: `Venue Conflict: ${a.venue}`,
          message: `${a.code} (${a.title}, ${a.startTime}-${a.endTime}) and ${b.code} (${b.title}, ${b.startTime}-${b.endTime}) are both booked at ${a.venue} on ${a.date}.`,
          entityType: 'Event',
          entityIds: [String(a._id), String(b._id)],
          metrics: { venue: a.venue, date: a.date, eventA: a.code, eventB: b.code },
        });
      }
    }
  }

  // 7. Venue Closures & Capacity Violations + Speaker Cancellations
  const venueById = new Map(venues.map((v) => [String(v._id), v]));
  const venueByName = new Map(venues.map((v) => [normalizeVenue(v.name), v]));
  for (const v of venues) {
    if (v.status === 'Closed') {
      detected.push({
        fingerprint: `venue:closed:${v._id}`,
        type: 'Venue Closed',
        severity: 'Warning',
        title: `Venue Closed: ${v.name} (${v.code})`,
        message: `${v.name} (capacity ${v.capacity}) is currently closed${v.closedReason ? `: ${v.closedReason}` : '.'}`,
        entityType: 'Venue',
        entityIds: [String(v._id)],
        metrics: { venueCode: v.code, capacity: v.capacity, closedReason: v.closedReason },
      });
    }
  }
  for (const ev of activeEvents) {
    const venue = (ev.venueRef && venueById.get(String(ev.venueRef))) || venueByName.get(normalizeVenue(ev.venue));
    if (venue && venue.status === 'Closed' && ev.status !== 'Completed') {
      detected.push({
        fingerprint: `event:in-closed-venue:${ev._id}`,
        type: 'Venue Closed',
        severity: 'Critical',
        title: `Event in Closed Venue: ${ev.code}`,
        message: `${ev.title} is still assigned to closed venue ${venue.name}. Reschedule or relocate immediately.`,
        entityType: 'Event',
        entityIds: [String(ev._id), String(venue._id)],
      });
    }
    if (venue && Number(ev.expectedAttendance) > Number(venue.capacity)) {
      detected.push({
        fingerprint: `event:capacity-exceeded:${ev._id}`,
        type: 'Venue Capacity Exceeded',
        severity: 'Critical',
        title: `Capacity Exceeded: ${ev.code} ${ev.title}`,
        message: `${ev.title} expects ${ev.expectedAttendance} attendees, exceeding ${venue.name}'s capacity of ${venue.capacity}.`,
        entityType: 'Event',
        entityIds: [String(ev._id), String(venue._id)],
        metrics: { expectedAttendance: ev.expectedAttendance, venueCapacity: venue.capacity },
      });
    }
    if (ev.speakerRequired && ev.speakerStatus === 'Cancelled') {
      detected.push({
        fingerprint: `event:speaker-cancelled:${ev._id}`,
        type: 'Speaker Cancelled',
        severity: 'Critical',
        title: `Speaker Cancelled: ${ev.code} ${ev.title}`,
        message: `Required speaker ${ev.speakerName || ''} cancelled for ${ev.title}.`,
        entityType: 'Event',
        entityIds: [String(ev._id)],
      });
    }
  }

  // Sync with Alert collection using atomic upserts (prevents E11000 duplicate fingerprint races on concurrent POSTs)
  const now = new Date();
  const dedupedDetected = Array.from(new Map(detected.map((d) => [d.fingerprint, d])).values());
  const activeFingerprints = new Set(dedupedDetected.map((d) => d.fingerprint));
  const existingAlerts = await Alert.find().lean();
  const existingByFp = new Map(existingAlerts.map((a) => [a.fingerprint, a]));

  const ops = [];
  for (const item of dedupedDetected) {
    const existing = existingByFp.get(item.fingerprint);
    const shouldReopen = !existing || existing.status === 'Resolved';
    const setFields = {
      type: item.type,
      severity: item.severity,
      title: item.title,
      message: item.message,
      entityType: item.entityType,
      entityIds: item.entityIds,
      metrics: item.metrics,
      lastSeenAt: now,
    };
    if (shouldReopen) {
      setFields.status = 'Active';
      setFields.resolvedAt = null;
      setFields.resolutionNote = '';
      setFields.detectedAt = now;
    }
    ops.push({
      updateOne: {
        filter: { fingerprint: item.fingerprint },
        update: { $set: setFields },
        upsert: true,
      },
    });
  }

  for (const existing of existingAlerts) {
    if (!activeFingerprints.has(existing.fingerprint) && existing.status !== 'Resolved') {
      ops.push({
        updateOne: {
          filter: { _id: existing._id },
          update: {
            $set: {
              status: 'Resolved',
              resolvedAt: now,
              resolutionNote: 'Automatically cleared by crisis scan — issue no longer detected.',
            },
          },
        },
      });
    }
  }

  if (ops.length > 0) {
    await Alert.bulkWrite(ops, { ordered: false });
  }

  const activeAlerts = await Alert.find({ status: { $in: ['Active', 'Acknowledged'] } })
    .sort({ createdAt: -1 })
    .lean();

  const severityOrder = { Critical: 0, Warning: 1, Informational: 2 };
  activeAlerts.sort((a, b) => (severityOrder[a.severity] ?? 9) - (severityOrder[b.severity] ?? 9));

  return {
    scannedAt: now,
    totalDetected: detected.length,
    criticalCount: activeAlerts.filter((a) => a.severity === 'Critical').length,
    warningCount: activeAlerts.filter((a) => a.severity === 'Warning').length,
    infoCount: activeAlerts.filter((a) => a.severity === 'Informational').length,
    activeAlerts,
  };
}
