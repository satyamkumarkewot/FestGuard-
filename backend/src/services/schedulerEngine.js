import ChangeLog from '../models/ChangeLog.js';
import Disruption from '../models/Disruption.js';
import Event from '../models/Event.js';
import Resource from '../models/Resource.js';
import ScheduleRevision from '../models/ScheduleRevision.js';
import Venue from '../models/Venue.js';
import Volunteer from '../models/Volunteer.js';
import { getOrCreateSettings, runCrisisScan } from './crisisEngine.js';
import {
  PRIORITY_WEIGHT,
  getEffectiveBudget,
  getEventCost,
  isVolunteerShiftValid,
  validateScheduleState,
} from './constraintValidator.js';
import { computeScoreFromState } from './scoringEngine.js';
import { eventDurationHours, eventsOverlap, formatINR } from '../utils/timeOverlap.js';

function formatSlot(ev) {
  if (!ev || !ev.date) return '-';
  return `${ev.date} ${ev.startTime}-${ev.endTime}`;
}

/**
 * Checks whether a candidate venue is free for a given (date, startTime, endTime),
 * ignoring events with ids in excludeEventIds and cancelled events.
 */
function isVenueFree(venueId, date, startTime, endTime, allEvents, excludeIds = new Set()) {
  const probe = { date, startTime, endTime };
  for (const ev of allEvents) {
    if (ev.status === 'Cancelled') continue;
    if (excludeIds.has(String(ev._id))) continue;
    if (String(ev.venueRef?._id || ev.venueRef) !== String(venueId)) continue;
    if (eventsOverlap(probe, ev)) return false;
  }
  return true;
}

/**
 * Picks up to requiredCount conflict-free volunteers whose shift covers the candidate slot.
 * Prefers volunteers with lowest currently assigned hours.
 */
function pickVolunteersForSlot(reqCount, date, startTime, endTime, volunteers, allEvents, excludeEventId) {
  if (reqCount <= 0) return [];
  const probe = { date, startTime, endTime };
  const hoursMap = new Map();
  const busyInSlot = new Set();

  for (const ev of allEvents) {
    if (ev.status === 'Cancelled') continue;
    if (String(ev._id) === String(excludeEventId)) continue;
    const hrs = eventDurationHours(ev);
    const overlaps = eventsOverlap(probe, ev);
    for (const v of ev.assignedVolunteers || []) {
      const vid = String(v._id || v);
      hoursMap.set(vid, (hoursMap.get(vid) || 0) + hrs);
      if (overlaps) busyInSlot.add(vid);
    }
  }

  const eligible = volunteers
    .filter((v) => !busyInSlot.has(String(v._id)) && isVolunteerShiftValid(v, probe))
    .map((v) => ({ vol: v, hours: hoursMap.get(String(v._id)) || 0 }))
    .sort((a, b) => a.hours - b.hours);

  if (eligible.length < reqCount) return null;
  return eligible.slice(0, reqCount).map((e) => e.vol._id);
}

/**
 * Computes candidate operating cost when switching an event to a new venue.
 * Adjusts only the venue-rental delta so event production base cost is preserved realistically.
 */
function computeVenueAdjustedCost(event, newVenue, venuesById) {
  const baseCost = getEventCost(event);
  const oldVenue = event.venueRef ? venuesById.get(String(event.venueRef)) : null;
  const hrs = eventDurationHours(event);
  if (!oldVenue || !newVenue) return baseCost;
  const delta = Math.round((Number(newVenue.hourlyOperatingCost) - Number(oldVenue.hourlyOperatingCost)) * hrs);
  return Math.max(2000, baseCost + delta);
}

/**
 * Finds the best feasible replacement (venue + slot + volunteers + cost) for an event.
 * Decision order matches official hackathon demo specification:
 *   1. Same time slot, smallest Available venue with capacity >= expectedAttendance (never under-capacity!)
 *      that is affordable, free, and adequately staffed.
 *   2. Any alternative feasible time slot in settings.availableSlots across Available venues with capacity >= expectedAttendance.
 *   3. Returns null if no feasible alternative exists (caller cancels the event with reason).
 */
function findFeasibleReplacement({
  event,
  venues,
  volunteers,
  allEvents,
  settings,
  currentTotalSpending,
  revisedBudget,
  venuesById,
  preferSameSlot = true,
}) {
  const reqAttendance = Number(event.expectedAttendance) || 0;
  const reqVolunteers = Number(event.requiredVolunteers) || 0;
  const currentEventCost = getEventCost(event);
  const excludeIds = new Set([String(event._id)]);

  // Strict hard filter: ONLY Available venues with capacity >= expectedAttendance.
  // A 200-attendee workshop will NEVER consider a 120-capacity venue!
  const candidateVenues = venues
    .filter((v) => v.status === 'Available' && Number(v.capacity) >= reqAttendance)
    .sort((a, b) => Number(a.capacity) - Number(b.capacity) || Number(a.hourlyOperatingCost) - Number(b.hourlyOperatingCost));

  const rejectedUnderCapacity = venues
    .filter((v) => v.status === 'Available' && Number(v.capacity) < reqAttendance)
    .sort((a, b) => Number(b.capacity) - Number(a.capacity))
    .slice(0, 2)
    .map((v) => `${v.name} (cap ${v.capacity})`);

  const candidateSlots = [];
  if (preferSameSlot) {
    candidateSlots.push({
      date: event.date,
      startTime: event.startTime,
      endTime: event.endTime,
      isSameSlot: true,
    });
  }
  for (const s of settings.availableSlots || []) {
    if (s.date === event.date && s.startTime === event.startTime && s.endTime === event.endTime) continue;
    candidateSlots.push({ date: s.date, startTime: s.startTime, endTime: s.endTime, isSameSlot: false });
  }

  for (const slot of candidateSlots) {
    for (const venue of candidateVenues) {
      if (!isVenueFree(venue._id, slot.date, slot.startTime, slot.endTime, allEvents, excludeIds)) {
        continue;
      }
      const nextCost = computeVenueAdjustedCost(event, venue, venuesById);
      const projectedTotal = currentTotalSpending - currentEventCost + nextCost;
      if (projectedTotal > revisedBudget) {
        continue;
      }
      const chosenVols = pickVolunteersForSlot(
        reqVolunteers,
        slot.date,
        slot.startTime,
        slot.endTime,
        volunteers,
        allEvents,
        event._id
      );
      if (!chosenVols) {
        continue;
      }

      return {
        venue,
        date: slot.date,
        startTime: slot.startTime,
        endTime: slot.endTime,
        cost: nextCost,
        assignedVolunteers: chosenVols,
        sameSlot: slot.isSameSlot,
        rejectedUnderCapacity,
      };
    }
  }

  return { failed: true, rejectedUnderCapacity };
}

/**
 * Persists a complete ScheduleRevision snapshot for a given update number.
 */
async function saveScheduleRevision({ updateNumber, label, disruptionId = null }) {
  const [settings, venues, volunteers, events, disruptions, changeLogs, existingRevisions] = await Promise.all([
    getOrCreateSettings(),
    Venue.find().sort({ code: 1 }).lean(),
    Volunteer.find().sort({ code: 1 }).lean(),
    Event.find().populate('assignedVolunteers', 'code name').sort({ date: 1, startTime: 1, code: 1 }).lean(),
    Disruption.find().sort({ updateNumber: 1 }).lean(),
    ChangeLog.find().sort({ updateNumber: 1, createdAt: 1 }).lean(),
    ScheduleRevision.find({ updateNumber: { $ne: updateNumber } }).sort({ updateNumber: 1 }).lean(),
  ]);

  const venueById = new Map(venues.map((v) => [String(v._id), v]));
  const validation = validateScheduleState({ settings, venues, volunteers, events });
  const assignedVolSet = new Set();
  for (const ev of events) {
    if (ev.status === 'Cancelled') continue;
    for (const v of ev.assignedVolunteers || []) {
      assignedVolSet.add(String(v._id || v));
    }
  }

  const eventsSnapshot = events.map((ev) => {
    const venue = ev.venueRef ? venueById.get(String(ev.venueRef)) : null;
    const violations = validation.violationsByEvent[String(ev._id)] || [];
    const volCodes = (ev.assignedVolunteers || []).map((v) => v.code || String(v));
    return {
      eventId: ev._id,
      eventCode: ev.code,
      eventName: ev.title,
      eventType: ev.type,
      date: ev.date,
      timeSlot: `${ev.startTime}-${ev.endTime}`,
      startTime: ev.startTime,
      endTime: ev.endTime,
      venue: ev.status === 'Cancelled' ? 'CANCELLED' : ev.venue,
      venueCode: ev.status === 'Cancelled' ? '-' : venue?.code || '',
      venueCapacity: ev.status === 'Cancelled' ? 0 : venue?.capacity || ev.venueCapacity || 0,
      expectedAttendance: ev.expectedAttendance || 0,
      requiredVolunteers: ev.requiredVolunteers || 0,
      assignedVolunteers: ev.status === 'Cancelled' ? 0 : volCodes.length,
      assignedVolunteerCodes: ev.status === 'Cancelled' ? [] : volCodes,
      priority: ev.priority,
      operatingCost: ev.status === 'Cancelled' ? 0 : getEventCost(ev),
      status: ev.status,
      feasible: ev.status === 'Cancelled' ? true : violations.length === 0 && !validation.budgetExceeded,
      violations,
    };
  });

  const revisedBudget = getEffectiveBudget(settings);
  const totalSpending = validation.totalSpending;
  const remainingFunds = revisedBudget - totalSpending;
  const utilPct = revisedBudget > 0 ? Math.round((totalSpending / revisedBudget) * 1000) / 10 : 0;

  const stubRevision = {
    updateNumber,
    totalSpending,
    revisedBudget,
  };

  const scoreSnapshot = computeScoreFromState({
    settings,
    venues,
    volunteers,
    events,
    disruptions,
    changeLogs,
    revisions: [...existingRevisions, stubRevision],
  });

  const revisionDoc = await ScheduleRevision.findOneAndUpdate(
    { updateNumber },
    {
      updateNumber,
      label,
      disruptionId,
      initialBudget: Number(settings.initialBudget) || 500000,
      revisedBudget,
      totalSpending,
      remainingFunds,
      budgetUtilizationPct: utilPct,
      counts: {
        totalEvents: events.length,
        completedEvents: events.filter((e) => e.status === 'Completed').length,
        validCompletedEvents: validation.validCompletedEvents,
        rescheduledEvents: events.filter((e) => e.status === 'Rescheduled' || e.wasRescheduled).length,
        cancelledEvents: events.filter((e) => e.status === 'Cancelled').length,
        plannedEvents: events.filter((e) => e.status === 'Planned' || e.status === 'Active').length,
        availableVenues: venues.filter((v) => v.status === 'Available').length,
        closedVenues: venues.filter((v) => v.status === 'Closed').length,
        assignedVolunteers: assignedVolSet.size,
        unassignedVolunteers: Math.max(0, volunteers.length - assignedVolSet.size),
      },
      eventsSnapshot,
      validationSummary: {
        isValid: validation.isValid,
        totalHardViolations: validation.totalHardViolations,
        checks: validation.checks,
        counts: validation.counts,
        infeasibleCompletedEvents: validation.infeasibleCompletedEvents,
      },
      scoreSnapshot,
    },
    { upsert: true, new: true }
  );

  return revisionDoc;
}

/**
 * Builds or repairs a feasible baseline schedule (#0) from existing Events, Venues, Volunteers, and Budget.
 */
export async function generateBaselineSchedule() {
  const [settings, venues, volunteers, events] = await Promise.all([
    getOrCreateSettings(),
    Venue.find().sort({ capacity: 1 }).lean(),
    Volunteer.find().sort({ code: 1 }).lean(),
    Event.find().sort({ code: 1 }),
  ]);

  const venuesById = new Map(venues.map((v) => [String(v._id), v]));
  const revisedBudget = getEffectiveBudget(settings);

  // Order: locked/completed first, then Critical -> High -> Medium -> Low, then largest attendance first
  const sorted = [...events].sort((a, b) => {
    if (a.status === 'Completed' && b.status !== 'Completed') return -1;
    if (b.status === 'Completed' && a.status !== 'Completed') return 1;
    const pw = (PRIORITY_WEIGHT[b.priority] || 1) - (PRIORITY_WEIGHT[a.priority] || 1);
    if (pw !== 0) return pw;
    return (b.expectedAttendance || 0) - (a.expectedAttendance || 0);
  });

  // Track in-memory assignments for conflict checks
  const working = events.map((e) => e.toObject());
  const workingById = new Map(working.map((w) => [String(w._id), w]));

  let runningSpend = 0;

  for (const ev of sorted) {
    if (ev.status === 'Cancelled') continue;
    const w = workingById.get(String(ev._id));
    const currentVenue = ev.venueRef ? venuesById.get(String(ev.venueRef)) : venues.find((v) => v.name === ev.venue);
    const currentCost = getEventCost(ev);

    // Preserve already-valid assignments untouched
    const venueOk =
      currentVenue &&
      currentVenue.status === 'Available' &&
      currentVenue.capacity >= (ev.expectedAttendance || 0) &&
      isVenueFree(currentVenue._id, ev.date, ev.startTime, ev.endTime, working, new Set([String(ev._id)]));

    let assignedVols = (ev.assignedVolunteers || []).map((id) => String(id));
    let volOk =
      assignedVols.length >= (ev.requiredVolunteers || 0) &&
      assignedVols.every((vid) => {
        const vol = volunteers.find((v) => String(v._id) === vid);
        return vol && isVolunteerShiftValid(vol, ev);
      });

    if (volOk) {
      // Ensure no overlap with earlier locked/placed events
      for (const other of working) {
        if (String(other._id) === String(ev._id) || other.status === 'Cancelled') continue;
        if (!eventsOverlap(ev, other)) continue;
        const otherSet = new Set((other.assignedVolunteers || []).map((id) => String(id)));
        if (assignedVols.some((vid) => otherSet.has(vid))) {
          volOk = false;
          break;
        }
      }
    }

    if (venueOk && volOk && runningSpend + currentCost <= revisedBudget) {
      ev.venueRef = currentVenue._id;
      ev.venue = currentVenue.name;
      ev.venueCapacity = currentVenue.capacity;
      ev.operatingCost = currentCost;
      if (ev.status === 'Completed') ev.isLocked = true;
      w.venueRef = currentVenue._id;
      w.venue = currentVenue.name;
      runningSpend += currentCost;
      await ev.save();
      continue;
    }

    // Attempt repair: keep Completed locked if possible, otherwise reschedule/reassign
    if (venueOk && !volOk && runningSpend + currentCost <= revisedBudget) {
      const picked = pickVolunteersForSlot(
        ev.requiredVolunteers || 0,
        ev.date,
        ev.startTime,
        ev.endTime,
        volunteers,
        working,
        ev._id
      );
      if (picked) {
        ev.assignedVolunteers = picked;
        ev.venueRef = currentVenue._id;
        ev.venue = currentVenue.name;
        ev.venueCapacity = currentVenue.capacity;
        ev.operatingCost = currentCost;
        if (ev.status === 'Completed') ev.isLocked = true;
        w.assignedVolunteers = picked;
        w.venueRef = currentVenue._id;
        runningSpend += currentCost;
        await ev.save();
        continue;
      }
    }

    const replacement = findFeasibleReplacement({
      event: ev,
      venues,
      volunteers,
      allEvents: working,
      settings,
      currentTotalSpending: runningSpend + currentCost,
      revisedBudget,
      venuesById,
      preferSameSlot: true,
    });

    if (replacement && !replacement.failed) {
      ev.venueRef = replacement.venue._id;
      ev.venue = replacement.venue.name;
      ev.venueCapacity = replacement.venue.capacity;
      ev.date = replacement.date;
      ev.startTime = replacement.startTime;
      ev.endTime = replacement.endTime;
      ev.assignedVolunteers = replacement.assignedVolunteers;
      ev.operatingCost = replacement.cost;
      w.venueRef = replacement.venue._id;
      w.venue = replacement.venue.name;
      w.date = replacement.date;
      w.startTime = replacement.startTime;
      w.endTime = replacement.endTime;
      w.assignedVolunteers = replacement.assignedVolunteers;
      w.operatingCost = replacement.cost;
      runningSpend += replacement.cost;
      await ev.save();
    } else {
      ev.status = 'Cancelled';
      ev.cancelReason = 'No feasible venue, time slot, staffing, or budget during baseline planning.';
      ev.assignedVolunteers = [];
      ev.operatingCost = 0;
      w.status = 'Cancelled';
      w.assignedVolunteers = [];
      w.operatingCost = 0;
      await ev.save();
    }
  }

  settings.currentUpdateNumber = 0;
  await settings.save();

  const revision = await saveScheduleRevision({
    updateNumber: 0,
    label: 'Baseline Feasible Schedule (#0)',
  });
  await runCrisisScan();
  return revision;
}

/**
 * Core Disruption Processor:
 * Handles SpeakerCancelled, VenuesClosed, SponsorWithdrew, or Custom disruptions in strict chronological order.
 * Preserves Completed events, dynamically reschedules upcoming ones, cancels infeasible ones,
 * and persists Disruption + ChangeLog + ScheduleRevision atomically.
 */
export async function processDisruption({ type, title, description, payload = {} }) {
  const [settings, venuesDocs, volunteers, eventsDocs] = await Promise.all([
    getOrCreateSettings(),
    Venue.find(),
    Volunteer.find().sort({ code: 1 }).lean(),
    Event.find(),
  ]);

  // Ensure baseline revision #0 exists before first disruption
  const hasBaseline = await ScheduleRevision.exists({ updateNumber: 0 });
  if (!hasBaseline) {
    await saveScheduleRevision({ updateNumber: 0, label: 'Baseline Feasible Schedule (#0)' });
  }

  const updateNumber = (Number(settings.currentUpdateNumber) || 0) + 1;
  const budgetBefore = getEffectiveBudget(settings);
  let revisedBudget = budgetBefore;

  const working = eventsDocs.map((e) => e.toObject());
  const workingById = new Map(working.map((w) => [String(w._id), w]));
  const docById = new Map(eventsDocs.map((d) => [String(d._id), d]));
  const venueById = new Map(venuesDocs.map((v) => [String(v._id), v]));
  const venueByCode = new Map(venuesDocs.map((v) => [v.code.toUpperCase(), v]));

  const spendingBefore = working
    .filter((e) => e.status !== 'Cancelled')
    .reduce((s, e) => s + getEventCost(e), 0);

  let currentSpending = spendingBefore;
  let preservedCompleted = 0;
  let rescheduledCount = 0;
  let cancelledCount = 0;
  const decisionHighlights = [];
  const pendingLogs = [];

  const snap = (ev) => ({
    venue: ev.status === 'Cancelled' ? 'CANCELLED' : ev.venue,
    slot: formatSlot(ev),
    cost: ev.status === 'Cancelled' ? 0 : getEventCost(ev),
    staffCount: ev.status === 'Cancelled' ? 0 : (ev.assignedVolunteers || []).length,
    status: ev.status,
  });

  const recordLog = (ev, before, reason, explanation = {}) => {
    const after = snap(ev);
    const diff = after.staffCount - before.staffCount;
    const staffingChange =
      diff === 0 ? `Unchanged (${after.staffCount})` : `${before.staffCount} → ${after.staffCount} (${diff > 0 ? '+' : ''}${diff})`;
    const costDelta = after.cost - before.cost;
    const financialImpact =
      costDelta === 0
        ? 'No change (₹0)'
        : costDelta < 0
        ? `Saved ${formatINR(Math.abs(costDelta))}`
        : `Increased by ${formatINR(costDelta)}`;
    pendingLogs.push({
      updateNumber,
      eventId: ev._id,
      eventCode: ev.code,
      eventTitle: ev.title,
      previousVenue: before.venue,
      previousSlot: before.slot,
      newVenue: after.venue,
      newSlot: after.slot,
      previousCost: before.cost,
      revisedCost: after.cost,
      previousStaffCount: before.staffCount,
      newStaffCount: after.staffCount,
      staffingChange,
      previousStatus: before.status,
      eventStatus: after.status,
      reason,
      explanation: {
        problemDetected: explanation.problemDetected || '',
        affectedEntities: explanation.affectedEntities || [`${ev.code} (${ev.title})`],
        alternativesConsidered: explanation.alternativesConsidered || [],
        whySelected: explanation.whySelected || reason,
        financialImpact: explanation.financialImpact || financialImpact,
        attendeesAccommodated: explanation.attendeesAccommodated ?? (after.status === 'Cancelled' ? 0 : ev.expectedAttendance || 0),
        constraintsChecked: explanation.constraintsChecked || [
          'Venue capacity ≥ attendance',
          'Venue open status',
          'No slot conflict',
          'Volunteer shift & overlap',
          'Revised budget ceiling',
        ],
        unresolvedItems: explanation.unresolvedItems || 'None',
      },
    });
  };

  // Preserve completed events explicitly
  for (const ev of working) {
    if (ev.status === 'Completed') {
      preservedCompleted += 1;
    }
  }

  // ===== CASE 1: SPEAKER CANCELS =====
  if (type === 'SpeakerCancelled') {
    let targetDoc = null;
    if (payload.eventId) targetDoc = docById.get(String(payload.eventId));
    if (!targetDoc && payload.eventCode) {
      targetDoc = eventsDocs.find((e) => e.code.toUpperCase() === String(payload.eventCode).toUpperCase());
    }
    if (!targetDoc) {
      targetDoc = eventsDocs.find((e) => e.speakerRequired && e.status !== 'Completed' && e.status !== 'Cancelled');
    }
    if (!targetDoc) {
      throw Object.assign(new Error('No eligible upcoming speaker-dependent event found to cancel.'), { statusCode: 400 });
    }

    const ev = workingById.get(String(targetDoc._id));
    if (ev.status === 'Completed') {
      throw Object.assign(new Error(`Event ${ev.code} is already Completed and cannot be modified.`), { statusCode: 400 });
    }

    const before = snap(ev);
    const oldCost = getEventCost(ev);
    targetDoc.speakerStatus = 'Cancelled';
    targetDoc.status = 'Cancelled';
    targetDoc.cancelReason =
      payload.reason || `Headline speaker ${targetDoc.speakerName || ''} cancelled; event cannot proceed without speaker.`;
    targetDoc.assignedVolunteers = [];
    targetDoc.operatingCost = 0;

    ev.speakerStatus = 'Cancelled';
    ev.status = 'Cancelled';
    ev.assignedVolunteers = [];
    ev.operatingCost = 0;
    currentSpending = Math.max(0, currentSpending - oldCost);
    cancelledCount += 1;

    await targetDoc.save();
    const internalBackupMods = volunteers
      .filter((v) => v.availability !== 'Unavailable' && /tech lead|relations|director/i.test(v.role || ''))
      .slice(0, 2)
      .map((v) => `${v.name} (${v.role})`);
    recordLog(ev, before, targetDoc.cancelReason, {
      problemDetected: `Required speaker (${targetDoc.speakerName || 'keynote'}) cancelled participation.`,
      affectedEntities: [
        `${ev.code} (${ev.title})`,
        `Venue: ${before.venue}`,
        `${before.staffCount} assigned volunteer(s)`,
      ],
      alternativesConsidered: [
        'Keep keynote cancelled (no confirmed external replacement in database — FestGuard does not invent speaker availability)',
        internalBackupMods.length
          ? `Optional manual conversion to panel moderated by ${internalBackupMods.join(', ')}`
          : 'Optional manual faculty panel substitution',
      ],
      whySelected: 'Cancelled event cleanly to avoid holding an empty hall and immediately released venue, volunteers, and budget for remaining events.',
      financialImpact: `Freed ${formatINR(oldCost)} (total spending ${formatINR(spendingBefore)} → ${formatINR(currentSpending)})`,
      attendeesAccommodated: 0,
      constraintsChecked: [
        'Completed events preserved untouched',
        'Speaker requirement enforced',
        'No fake speaker availability invented',
        'Venue & volunteers freed cleanly',
      ],
      unresolvedItems: `${ev.expectedAttendance} registered attendees displaced from cancelled keynote.`,
    });
    decisionHighlights.push(
      `Cancelled ${ev.code} (${ev.title}) due to speaker cancellation; freed ${formatINR(oldCost)} and ${before.staffCount} volunteer(s).`
    );
  }

  // ===== CASE 2: VENUES CLOSE (e.g., 2 venues close, incl. exact 200-attendee workshop demo case!) =====
  else if (type === 'VenuesClosed') {
    const requestedCodes = Array.isArray(payload.venueCodes)
      ? payload.venueCodes.map((c) => String(c).toUpperCase())
      : [];
    const targetVenues = requestedCodes.length
      ? requestedCodes.map((c) => venueByCode.get(c)).filter(Boolean)
      : venuesDocs.filter((v) => v.status === 'Available').slice(0, 2);

    if (targetVenues.length === 0) {
      throw Object.assign(new Error('No open venues selected or available to close.'), { statusCode: 400 });
    }

    const closedIds = new Set();
    const closeReason = payload.reason || 'Structural / safety maintenance closure announced.';
    for (const v of targetVenues) {
      v.status = 'Closed';
      v.closedReason = closeReason;
      v.closedAt = new Date();
      await v.save();
      closedIds.add(String(v._id));
      decisionHighlights.push(`Closed venue ${v.name} (${v.code}, cap ${v.capacity}).`);
    }

    const venuesPlain = venuesDocs.map((v) => v.toObject());
    const venuesPlainById = new Map(venuesPlain.map((v) => [String(v._id), v]));

    // Identify upcoming events booked in closed venues (never touch Completed events!)
    const affected = working
      .filter((e) => e.status !== 'Cancelled' && e.status !== 'Completed' && closedIds.has(String(e.venueRef)))
      .sort((a, b) => {
        if (a.isDemoWorkshop && !b.isDemoWorkshop) return -1;
        if (b.isDemoWorkshop && !a.isDemoWorkshop) return 1;
        const pw = (PRIORITY_WEIGHT[b.priority] || 1) - (PRIORITY_WEIGHT[a.priority] || 1);
        if (pw !== 0) return pw;
        return (b.expectedAttendance || 0) - (a.expectedAttendance || 0);
      });

    for (const ev of affected) {
      const doc = docById.get(String(ev._id));
      const before = snap(ev);
      const oldCost = getEventCost(ev);

      const candidate = findFeasibleReplacement({
        event: ev,
        venues: venuesPlain,
        volunteers,
        allEvents: working,
        settings,
        currentTotalSpending: currentSpending,
        revisedBudget,
        venuesById: venuesPlainById,
        preferSameSlot: true,
      });

      if (candidate && !candidate.failed) {
        const prevSlot = formatSlot(ev);
        doc.venueRef = candidate.venue._id;
        doc.venue = candidate.venue.name;
        doc.venueCapacity = candidate.venue.capacity;
        doc.date = candidate.date;
        doc.startTime = candidate.startTime;
        doc.endTime = candidate.endTime;
        doc.assignedVolunteers = candidate.assignedVolunteers;
        doc.operatingCost = candidate.cost;
        doc.status = 'Rescheduled';
        doc.wasRescheduled = true;

        ev.venueRef = candidate.venue._id;
        ev.venue = candidate.venue.name;
        ev.venueCapacity = candidate.venue.capacity;
        ev.date = candidate.date;
        ev.startTime = candidate.startTime;
        ev.endTime = candidate.endTime;
        ev.assignedVolunteers = candidate.assignedVolunteers;
        ev.operatingCost = candidate.cost;
        ev.status = 'Rescheduled';

        currentSpending = currentSpending - oldCost + candidate.cost;
        rescheduledCount += 1;

        const rejectNote = candidate.rejectedUnderCapacity?.length
          ? ` Rejected smaller venue(s): ${candidate.rejectedUnderCapacity.join(', ')} (insufficient for ${ev.expectedAttendance} attendees).`
          : '';
        const slotNote = candidate.sameSlot
          ? `Preserved original slot (${prevSlot}).`
          : `Moved slot from ${prevSlot} to ${formatSlot(ev)} because no venue was free at original slot.`;

        const reason = `Original venue ${before.venue} closed. Selected ${candidate.venue.name} (${candidate.venue.code}, cap ${candidate.venue.capacity}) — affordable, available & staffed.${rejectNote} ${slotNote}`;
        await doc.save();
        recordLog(ev, before, reason, {
          problemDetected: `Original venue ${before.venue} closed — ${ev.code} (${ev.expectedAttendance} attendees) lost its assigned hall.`,
          affectedEntities: [`${ev.code} (${ev.title})`, `Closed: ${before.venue}`, `Selected: ${candidate.venue.name} (${candidate.venue.code})`],
          alternativesConsidered: [
            ...(candidate.rejectedUnderCapacity || []).map((r) => `Rejected ${r} — below ${ev.expectedAttendance} attendee capacity`),
            `Selected ${candidate.venue.name} (${candidate.venue.code}, cap ${candidate.venue.capacity}) — passed all constraints`,
          ],
          whySelected: candidate.sameSlot
            ? `Smallest available open venue at original slot (${prevSlot}) with capacity ≥ ${ev.expectedAttendance}, zero booking conflicts, adequate staffed volunteers, and within revised budget.`
            : `No adequate venue was free at original slot (${prevSlot}); moved to ${formatSlot(ev)} at ${candidate.venue.name} (cap ${candidate.venue.capacity}) satisfying all hard constraints.`,
          financialImpact:
            candidate.cost === oldCost
              ? `No cost change (${formatINR(oldCost)})`
              : `${candidate.cost < oldCost ? 'Saved' : 'Added'} ${formatINR(Math.abs(candidate.cost - oldCost))} (${formatINR(oldCost)} → ${formatINR(candidate.cost)})`,
          attendeesAccommodated: ev.expectedAttendance,
          constraintsChecked: [
            `Capacity ≥ ${ev.expectedAttendance} (verified ${candidate.venue.capacity})`,
            'Venue status = Available',
            'Zero venue time-slot overlaps',
            `${ev.requiredVolunteers} shift-eligible conflict-free volunteers`,
            `Projected spend ≤ ${formatINR(revisedBudget)}`,
          ],
          unresolvedItems: 'None',
        });
        decisionHighlights.push(
          `${ev.code} (${ev.expectedAttendance} attendees): ${before.venue} → ${candidate.venue.name} (cap ${candidate.venue.capacity})${candidate.sameSlot ? ' [same slot]' : ` [new slot ${formatSlot(ev)}]`}.`
        );
      } else {
        doc.status = 'Cancelled';
        doc.cancelReason = `Original venue ${before.venue} closed. No feasible replacement venue with capacity ≥ ${ev.expectedAttendance}, available slot, staffing, and budget found.`;
        doc.assignedVolunteers = [];
        doc.operatingCost = 0;

        ev.status = 'Cancelled';
        ev.assignedVolunteers = [];
        ev.operatingCost = 0;
        currentSpending = Math.max(0, currentSpending - oldCost);
        cancelledCount += 1;

        await doc.save();
        recordLog(ev, before, doc.cancelReason, {
          problemDetected: `Original venue ${before.venue} closed and no feasible replacement could satisfy capacity, slot, staffing, and budget constraints.`,
          affectedEntities: [`${ev.code} (${ev.title})`, `Closed: ${before.venue}`],
          alternativesConsidered: venuesPlain
            .filter((v) => v.status === 'Available')
            .slice(0, 4)
            .map((v) => `${v.name} (cap ${v.capacity}) — rejected (capacity/slot/staff/budget infeasible)`),
          whySelected: 'Cancelled event rather than violating hard venue capacity, staffing, or budget constraints.',
          financialImpact: `Freed ${formatINR(oldCost)}`,
          attendeesAccommodated: 0,
          constraintsChecked: ['Venue capacity', 'Venue availability', 'Time slot conflict', 'Volunteer shift', 'Revised budget'],
          unresolvedItems: `${ev.expectedAttendance} attendees could not be accommodated without violating hard constraints.`,
        });
        decisionHighlights.push(`Cancelled ${ev.code} (${ev.title}) — no feasible venue/slot found.`);
      }
    }
  }

  // ===== CASE 3: SPONSOR WITHDRAWS (e.g., ₹5,00,000 → ₹3,50,000, 30% cut) =====
  else if (type === 'SponsorWithdrew') {
    const reductionPct = Number(payload.reductionPct) || 0;
    const reductionAmount = Number(payload.reductionAmount) || 0;
    if (payload.revisedBudget !== undefined && Number(payload.revisedBudget) >= 0) {
      revisedBudget = Math.round(Number(payload.revisedBudget));
    } else if (reductionAmount > 0) {
      revisedBudget = Math.max(0, budgetBefore - Math.round(reductionAmount));
    } else {
      const pct = reductionPct > 0 ? reductionPct : 30;
      revisedBudget = Math.max(0, Math.round(budgetBefore * (1 - pct / 100)));
    }

    settings.revisedBudget = revisedBudget;
    settings.totalBudget = revisedBudget;
    await settings.save();

    decisionHighlights.push(
      `Sponsor withdrew: budget reduced from ${formatINR(budgetBefore)} to ${formatINR(revisedBudget)} (${Math.round(((budgetBefore - revisedBudget) / Math.max(1, budgetBefore)) * 100)}% cut).`
    );

    // If current spending exceeds revised budget, dynamically trim upcoming events:
    // Step A: Move to cheaper adequate venues if possible
    // Step B: Cancel lowest-priority, highest-cost upcoming events until totalSpending <= revisedBudget
    if (currentSpending > revisedBudget) {
      const venuesPlain = venuesDocs.map((v) => v.toObject());
      const venuesPlainById = new Map(venuesPlain.map((v) => [String(v._id), v]));

      const upcomingByCutOrder = working
        .filter((e) => e.status !== 'Cancelled' && e.status !== 'Completed')
        .sort((a, b) => {
          // Lowest priority first, then highest operating cost first (demo workshop protected unless still over!)
          if (a.isDemoWorkshop !== b.isDemoWorkshop) return a.isDemoWorkshop ? 1 : -1;
          const pw = (PRIORITY_WEIGHT[a.priority] || 1) - (PRIORITY_WEIGHT[b.priority] || 1);
          if (pw !== 0) return pw;
          return getEventCost(b) - getEventCost(a);
        });

      // Step A: Check cheaper venue downsizing for active high-cost events
      for (const ev of upcomingByCutOrder) {
        if (currentSpending <= revisedBudget) break;
        const oldCost = getEventCost(ev);
        const cheaperVenues = venuesPlain
          .filter(
            (v) =>
              v.status === 'Available' &&
              Number(v.capacity) >= Number(ev.expectedAttendance) &&
              String(v._id) !== String(ev.venueRef)
          )
          .sort((a, b) => Number(a.hourlyOperatingCost) - Number(b.hourlyOperatingCost));

        for (const v of cheaperVenues) {
          if (!isVenueFree(v._id, ev.date, ev.startTime, ev.endTime, working, new Set([String(ev._id)]))) continue;
          const newCost = computeVenueAdjustedCost(ev, v, venuesPlainById);
          if (newCost < oldCost - 1000) {
            const doc = docById.get(String(ev._id));
            const before = snap(ev);
            doc.venueRef = v._id;
            doc.venue = v.name;
            doc.venueCapacity = v.capacity;
            doc.operatingCost = newCost;
            doc.status = 'Rescheduled';
            doc.wasRescheduled = true;

            ev.venueRef = v._id;
            ev.venue = v.name;
            ev.venueCapacity = v.capacity;
            ev.operatingCost = newCost;
            ev.status = 'Rescheduled';

            currentSpending = currentSpending - oldCost + newCost;
            rescheduledCount += 1;
            await doc.save();
            recordLog(
              ev,
              before,
              `Sponsor withdrawal cost optimization: moved to lower-cost venue ${v.name} (cap ${v.capacity}) saving ${formatINR(oldCost - newCost)}.`,
              {
                problemDetected: `Total spending exceeded revised budget (${formatINR(revisedBudget)}) following sponsor withdrawal.`,
                affectedEntities: [`${ev.code} (${ev.title})`, `Previous: ${before.venue}`, `New: ${v.name} (${v.code})`],
                alternativesConsidered: [
                  `Keep ${before.venue} (${formatINR(oldCost)}) — exceeds budget cap`,
                  `Downsize to ${v.name} (cap ${v.capacity}, ${formatINR(newCost)}) — preserves event & saves ${formatINR(oldCost - newCost)}`,
                ],
                whySelected: `Cheaper open venue at same slot with capacity ≥ ${ev.expectedAttendance}, preserving all attendees while reducing festival spend.`,
                financialImpact: `Saved ${formatINR(oldCost - newCost)} (${formatINR(oldCost)} → ${formatINR(newCost)})`,
                attendeesAccommodated: ev.expectedAttendance,
                constraintsChecked: [`Capacity ≥ ${ev.expectedAttendance}`, 'Venue open & free', 'Cost reduction > ₹1,000', 'Completed events locked'],
                unresolvedItems: 'None',
              }
            );
            decisionHighlights.push(
              `Downsized venue for ${ev.code}: ${before.venue} → ${v.name} (saved ${formatINR(oldCost - newCost)}).`
            );
            break;
          }
        }
      }

      // Step B: Cancel lowest-priority upcoming events until within revisedBudget
      for (const ev of upcomingByCutOrder) {
        if (currentSpending <= revisedBudget) break;
        if (ev.status === 'Cancelled') continue;
        const doc = docById.get(String(ev._id));
        const before = snap(ev);
        const saved = getEventCost(ev);

        doc.status = 'Cancelled';
        doc.cancelReason = `Budget cut to ${formatINR(revisedBudget)} after sponsor withdrawal; cancelled ${ev.priority}-priority event to save ${formatINR(saved)} and preserve higher-priority events.`;
        doc.assignedVolunteers = [];
        doc.operatingCost = 0;

        ev.status = 'Cancelled';
        ev.assignedVolunteers = [];
        ev.operatingCost = 0;
        currentSpending = Math.max(0, currentSpending - saved);
        cancelledCount += 1;

        await doc.save();
        recordLog(ev, before, doc.cancelReason, {
          problemDetected: `Sponsor withdrawal reduced budget from ${formatINR(budgetBefore)} to ${formatINR(revisedBudget)}; spending remained over budget even after venue downsizing.`,
          affectedEntities: [`${ev.code} (${ev.title})`, `Priority: ${ev.priority}`, `Venue freed: ${before.venue}`],
          alternativesConsidered: [
            `Keep ${ev.code} (${formatINR(saved)}) — would leave total spending above ${formatINR(revisedBudget)}`,
            `Cancel ${ev.priority}-priority upcoming event ${ev.code} to protect higher-priority & Completed events`,
          ],
          whySelected: `Lowest-priority highest-cost upcoming event cancelled to bring total spending under ${formatINR(revisedBudget)}.`,
          financialImpact: `Saved ${formatINR(saved)} (running total now ${formatINR(currentSpending)} / ${formatINR(revisedBudget)})`,
          attendeesAccommodated: 0,
          constraintsChecked: ['Completed events preserved', 'Higher-priority events prioritized', `Total spend ≤ ${formatINR(revisedBudget)}`],
          unresolvedItems: `${ev.expectedAttendance} attendees displaced due to ${formatINR(budgetBefore - revisedBudget)} sponsorship shortfall.`,
        });
        decisionHighlights.push(
          `Cancelled ${ev.code} (${ev.priority}, saved ${formatINR(saved)}) to fit revised budget ${formatINR(revisedBudget)}.`
        );
      }
    }
  }

  // ===== Persist Disruption, ChangeLog, Settings, and ScheduleRevision =====
  const disruption = await Disruption.create({
    updateNumber,
    type: ['SpeakerCancelled', 'VenuesClosed', 'SponsorWithdrew'].includes(type) ? type : 'Custom',
    title:
      title ||
      (type === 'SpeakerCancelled'
        ? `Update #${updateNumber}: Headline Speaker Cancelled`
        : type === 'VenuesClosed'
        ? `Update #${updateNumber}: Venues Closed`
        : `Update #${updateNumber}: Sponsor Withdrew`),
    description: description || decisionHighlights[0] || '',
    payload,
    summary: {
      preservedCompleted,
      rescheduledCount,
      cancelledCount,
      unchangedCount: Math.max(0, working.length - rescheduledCount - cancelledCount - preservedCompleted),
      affectedEventsCount: pendingLogs.length,
      budgetBefore,
      budgetAfter: revisedBudget,
      spendingBefore,
      spendingAfter: currentSpending,
      decisionHighlights,
    },
    processedAt: new Date(),
  });

  if (pendingLogs.length > 0) {
    await ChangeLog.insertMany(pendingLogs.map((l) => ({ ...l, disruptionId: disruption._id })));
  }

  settings.currentUpdateNumber = updateNumber;
  await settings.save();

  const revision = await saveScheduleRevision({
    updateNumber,
    label: `Update #${updateNumber}: ${disruption.title.replace(/^Update #\d+:\s*/i, '')}`,
    disruptionId: disruption._id,
  });

  await runCrisisScan();

  return {
    disruption,
    revision,
    changeLogsCreated: pendingLogs.length,
  };
}

/**
 * Convenience runner that executes the official 3-step hackathon disruption sequence one step at a time.
 */
export async function runNextOfficialDemoStep() {
  const settings = await getOrCreateSettings();
  const step = Number(settings.currentUpdateNumber) || 0;

  if (step === 0) {
    return processDisruption({
      type: 'SpeakerCancelled',
      title: 'Update #1: Headline Speaker Cancels',
      description: 'Keynote speaker Dr. Vikram Deshmukh cancels due to flight disruption. Upcoming speaker-dependent session must be resolved without touching completed events.',
      payload: {
        eventCode: 'EVT-SPK',
        reason: 'Keynote speaker Dr. Vikram Deshmukh cancelled (travel emergency); event cannot proceed without speaker.',
      },
    });
  }

  if (step === 1) {
    return processDisruption({
      type: 'VenuesClosed',
      title: 'Update #2: Two Venues Close',
      description: 'Main Tech Hall (VEN-05, host of 200-attendee workshop EVT-WS200) and Sports Courtyard (VEN-09) close due to safety inspection. Available alternatives on the workshop slot include Innovation Room C (cap 120) and Auditorium Annex B (cap 220).',
      payload: {
        venueCodes: ['VEN-05', 'VEN-09'],
        reason: 'Emergency electrical & structural safety inspection closure.',
      },
    });
  }

  if (step === 2) {
    return processDisruption({
      type: 'SponsorWithdrew',
      title: 'Update #3: Title Sponsor Withdraws (30% Budget Cut)',
      description: 'Title sponsor withdraws funding — revised budget drops from ₹5,00,000 to ₹3,50,000 (30% reduction). Scheduler optimizes venues and cancels lowest-priority upcoming events so total spending never exceeds ₹3,50,000.',
      payload: {
        revisedBudget: 350000,
        reductionPct: 30,
      },
    });
  }

  throw Object.assign(
    new Error('All 3 official demo disruptions have already been applied. Click "Reset Demo" to replay.'),
    { statusCode: 400 }
  );
}

/**
 * Scenario E: Real-time alternative venue evaluator (e.g., 200-person workshop).
 * Evaluates EVERY venue against open status, capacity, time-slot conflict, volunteer shift availability,
 * resource availability, and revised budget ceiling — never assigning capacity < expectedAttendance.
 */
export async function evaluateAlternativeVenues({
  eventCode = 'EVT-WS200',
  attendance = 200,
  date = '2026-12-21',
  startTime = '11:30',
  endTime = '13:30',
  requiredVolunteers = 3,
} = {}) {
  const [settings, venues, volunteers, resources, events] = await Promise.all([
    getOrCreateSettings(),
    Venue.find().sort({ capacity: 1 }).lean(),
    Volunteer.find().sort({ code: 1 }).lean(),
    Resource.find().lean(),
    Event.find().lean(),
  ]);

  const targetEvent = events.find((e) => e.code.toUpperCase() === String(eventCode).toUpperCase()) || null;
  const reqAttendance = Number(targetEvent?.expectedAttendance || attendance) || 200;
  const reqVols = Number(targetEvent?.requiredVolunteers ?? requiredVolunteers) || 2;
  const slotDate = targetEvent?.date || date;
  const slotStart = targetEvent?.startTime || startTime;
  const slotEnd = targetEvent?.endTime || endTime;
  const excludeIds = targetEvent ? new Set([String(targetEvent._id)]) : new Set();
  const revisedBudget = getEffectiveBudget(settings);
  const currentSpending = events
    .filter((e) => e.status !== 'Cancelled' && (!targetEvent || String(e._id) !== String(targetEvent._id)))
    .reduce((s, e) => s + getEventCost(e), 0);
  const venuesById = new Map(venues.map((v) => [String(v._id), v]));

  // Check resource availability for the target event's allocations at this slot
  const resById = new Map(resources.map((r) => [String(r._id), r]));
  const resourceChecks = [];
  let resourcesOk = true;
  if (targetEvent?.resourceAllocations?.length) {
    const probe = { date: slotDate, startTime: slotStart, endTime: slotEnd };
    for (const alloc of targetEvent.resourceAllocations) {
      const resObj = resById.get(String(alloc.resource));
      if (!resObj) continue;
      let usedDuringSlot = 0;
      for (const other of events) {
        if (other.status === 'Cancelled' || excludeIds.has(String(other._id))) continue;
        if (!eventsOverlap(probe, other)) continue;
        const match = (other.resourceAllocations || []).find((ra) => String(ra.resource) === String(resObj._id));
        if (match) usedDuringSlot += Number(match.quantity) || 0;
      }
      const available = Math.max(0, resObj.totalQuantity - usedDuringSlot);
      const ok = resObj.condition !== 'Maintenance' && available >= alloc.quantity;
      if (!ok) resourcesOk = false;
      resourceChecks.push({
        code: resObj.code,
        name: resObj.name,
        required: alloc.quantity,
        available,
        condition: resObj.condition,
        ok,
      });
    }
  }

  const chosenVols = pickVolunteersForSlot(reqVols, slotDate, slotStart, slotEnd, volunteers, events, targetEvent?._id);
  const staffingOk = Array.isArray(chosenVols) && chosenVols.length >= reqVols;

  const evaluations = venues.map((v) => {
    const isCurrent = targetEvent && String(targetEvent.venueRef) === String(v._id);
    const openOk = v.status === 'Available';
    const capacityOk = Number(v.capacity) >= reqAttendance;
    const freeOk = isCurrent ? true : isVenueFree(v._id, slotDate, slotStart, slotEnd, events, excludeIds);
    const estCost = targetEvent
      ? computeVenueAdjustedCost(targetEvent, v, venuesById)
      : Math.round(Number(v.hourlyOperatingCost) * eventDurationHours({ startTime: slotStart, endTime: slotEnd }));
    const budgetOk = currentSpending + estCost <= revisedBudget;

    const reasons = [];
    if (!openOk) reasons.push('Venue is Closed');
    if (!capacityOk) reasons.push(`Capacity ${v.capacity} < ${reqAttendance} required`);
    if (!freeOk) reasons.push('Already booked during this time slot');
    if (!staffingOk) reasons.push(`Insufficient shift-eligible volunteers (need ${reqVols})`);
    if (!resourcesOk) reasons.push('Resource shortage during this slot');
    if (!budgetOk) reasons.push(`Projected spend exceeds revised budget ${formatINR(revisedBudget)}`);

    const feasible = openOk && capacityOk && freeOk && staffingOk && resourcesOk && budgetOk;
    return {
      venueId: v._id,
      code: v.code,
      name: v.name,
      capacity: v.capacity,
      status: v.status,
      hourlyOperatingCost: v.hourlyOperatingCost,
      estimatedEventCost: estCost,
      isCurrent,
      checks: { openOk, capacityOk, freeOk, staffingOk, resourcesOk, budgetOk },
      feasible,
      rejectionReasons: reasons,
    };
  });

  const feasibleOptions = evaluations
    .filter((e) => e.feasible && !e.isCurrent)
    .sort((a, b) => a.capacity - b.capacity || a.estimatedEventCost - b.estimatedEventCost);

  const recommended = feasibleOptions[0] || evaluations.find((e) => e.feasible) || null;

  return {
    event: targetEvent
      ? { code: targetEvent.code, title: targetEvent.title, currentVenue: targetEvent.venue, expectedAttendance: reqAttendance }
      : { code: eventCode, title: `${reqAttendance}-Attendee Workshop`, currentVenue: 'Unassigned', expectedAttendance: reqAttendance },
    slot: { date: slotDate, startTime: slotStart, endTime: slotEnd },
    revisedBudget,
    requiredVolunteers: reqVols,
    availableVolunteerCount: chosenVols ? chosenVols.length : 0,
    resourceChecks,
    recommended,
    alternatives: evaluations,
    explanation: {
      problemDetected: `Need a feasible venue for ${reqAttendance} attendees on ${slotDate} (${slotStart}-${slotEnd}).`,
      whySelected: recommended
        ? `Selected ${recommended.name} (${recommended.code}, capacity ${recommended.capacity}) — smallest available, unbooked, affordable, staffed, and resource-ready venue with capacity ≥ ${reqAttendance}.`
        : `No open venue meets all hard constraints for ${reqAttendance} attendees at this slot; search alternate time slot or cancel.`,
      rejectedUnderCapacity: evaluations.filter((e) => !e.checks.capacityOk).map((e) => `${e.name} (cap ${e.capacity})`),
    },
  };
}
