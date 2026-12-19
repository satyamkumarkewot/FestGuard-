import Event from '../models/Event.js';
import Venue from '../models/Venue.js';
import Volunteer from '../models/Volunteer.js';
import { getOrCreateSettings } from './crisisEngine.js';
import { eventsOverlap, normalizeVenue, toMinutes } from '../utils/timeOverlap.js';

export const PRIORITY_WEIGHT = {
  Critical: 4,
  High: 3,
  Medium: 2,
  Low: 1,
};

export function getEffectiveBudget(settings) {
  return Number(settings.revisedBudget ?? settings.totalBudget ?? 500000);
}

export function getEventCost(ev) {
  if (ev.operatingCost !== undefined && ev.operatingCost !== null && ev.operatingCost > 0) {
    return Number(ev.operatingCost);
  }
  return Number(ev.plannedBudget) || 0;
}

export function isVolunteerShiftValid(vol, event) {
  if (!vol || vol.availability === 'Unavailable') return false;
  if (Array.isArray(vol.availableDays) && vol.availableDays.length > 0 && !vol.availableDays.includes(event.date)) {
    return false;
  }
  const shiftStart = toMinutes(vol.shiftStart || '00:00');
  const shiftEnd = toMinutes(vol.shiftEnd || '23:59');
  const evStart = toMinutes(event.startTime);
  const evEnd = toMinutes(event.endTime);
  return evStart >= shiftStart && evEnd <= shiftEnd;
}

/**
 * Pure, deterministic hard-constraint validator over in-memory arrays.
 * Used both live (via API) and inside the scheduler before committing revisions.
 */
export function validateScheduleState({ settings, venues, volunteers, events }) {
  const revisedBudget = getEffectiveBudget(settings);
  const venueById = new Map(venues.map((v) => [String(v._id), v]));
  const venueByNormName = new Map(venues.map((v) => [normalizeVenue(v.name), v]));
  const volunteerById = new Map(volunteers.map((v) => [String(v._id), v]));

  const nonCancelled = events.filter((e) => e.status !== 'Cancelled');
  const violationsByEvent = new Map();
  const addViolation = (evId, msg) => {
    const k = String(evId);
    if (!violationsByEvent.has(k)) violationsByEvent.set(k, []);
    violationsByEvent.get(k).push(msg);
  };

  let venueCapacityViolations = 0;
  let closedVenueViolations = 0;
  let staffingShortages = 0;
  let volunteerShiftViolations = 0;
  let volunteerOverlapConflicts = 0;
  let venueScheduleConflicts = 0;
  let speakerViolations = 0;

  // 1. Per-event checks
  for (const ev of nonCancelled) {
    const venue =
      (ev.venueRef && venueById.get(String(ev.venueRef._id || ev.venueRef))) ||
      venueByNormName.get(normalizeVenue(ev.venue)) ||
      null;

    if (!venue) {
      venueCapacityViolations += 1;
      addViolation(ev._id, `Venue "${ev.venue}" is not registered in the venue catalog.`);
    } else {
      if (venue.status === 'Closed' && ev.status !== 'Completed') {
        closedVenueViolations += 1;
        addViolation(ev._id, `Assigned venue ${venue.name} (${venue.code}) is Closed.`);
      }
      if (Number(ev.expectedAttendance) > Number(venue.capacity)) {
        venueCapacityViolations += 1;
        addViolation(
          ev._id,
          `Capacity exceeded: requires ${ev.expectedAttendance} seats, ${venue.name} has ${venue.capacity}.`
        );
      }
    }

    if (ev.speakerRequired && ev.speakerStatus === 'Cancelled') {
      speakerViolations += 1;
      addViolation(ev._id, `Required speaker (${ev.speakerName || 'keynote'}) cancelled.`);
    }

    const assignedIds = (ev.assignedVolunteers || []).map((v) => String(v._id || v));
    const uniqueAssigned = new Set(assignedIds);
    const reqVols = Number(ev.requiredVolunteers) || 0;
    if (uniqueAssigned.size < reqVols) {
      staffingShortages += 1;
      addViolation(
        ev._id,
        `Understaffed: requires ${reqVols} volunteer(s), has ${uniqueAssigned.size}.`
      );
    }

    for (const vid of uniqueAssigned) {
      const vol = volunteerById.get(vid);
      if (!vol) {
        volunteerShiftViolations += 1;
        addViolation(ev._id, `Assigned volunteer reference is missing.`);
        continue;
      }
      if (vol.availability === 'Unavailable') {
        volunteerShiftViolations += 1;
        addViolation(ev._id, `Volunteer ${vol.name} (${vol.code}) is Unavailable.`);
      } else if (!isVolunteerShiftValid(vol, ev)) {
        volunteerShiftViolations += 1;
        addViolation(
          ev._id,
          `Volunteer ${vol.code} shift (${vol.shiftStart || '08:00'}-${vol.shiftEnd || '22:00'}) or day does not cover ${ev.date} ${ev.startTime}-${ev.endTime}.`
        );
      }
    }
  }

  // 2. Pairwise venue schedule conflicts
  for (let i = 0; i < nonCancelled.length; i++) {
    for (let j = i + 1; j < nonCancelled.length; j++) {
      const a = nonCancelled[i];
      const b = nonCancelled[j];
      const sameVenue =
        (a.venueRef && b.venueRef && String(a.venueRef._id || a.venueRef) === String(b.venueRef._id || b.venueRef)) ||
        normalizeVenue(a.venue) === normalizeVenue(b.venue);
      if (sameVenue && eventsOverlap(a, b)) {
        venueScheduleConflicts += 1;
        addViolation(a._id, `Schedule conflict with ${b.code} at ${a.venue} (${a.date} ${a.startTime}-${a.endTime}).`);
        addViolation(b._id, `Schedule conflict with ${a.code} at ${b.venue} (${b.date} ${b.startTime}-${b.endTime}).`);
      }
    }
  }

  // 3. Volunteer overlapping assignments
  const eventsByVolunteer = new Map();
  for (const ev of nonCancelled) {
    const seen = new Set();
    for (const v of ev.assignedVolunteers || []) {
      const vid = String(v._id || v);
      if (seen.has(vid)) continue;
      seen.add(vid);
      if (!eventsByVolunteer.has(vid)) eventsByVolunteer.set(vid, []);
      eventsByVolunteer.get(vid).push(ev);
    }
  }

  const volunteerOverlapPairs = [];
  for (const [vid, volEvents] of eventsByVolunteer.entries()) {
    const vol = volunteerById.get(vid);
    for (let i = 0; i < volEvents.length; i++) {
      for (let j = i + 1; j < volEvents.length; j++) {
        if (eventsOverlap(volEvents[i], volEvents[j])) {
          volunteerOverlapConflicts += 1;
          volunteerOverlapPairs.push({
            volunteerCode: vol?.code || vid,
            volunteerName: vol?.name || 'Unknown',
            eventA: volEvents[i].code,
            eventB: volEvents[j].code,
            date: volEvents[i].date,
          });
          addViolation(
            volEvents[i]._id,
            `Volunteer ${vol?.code || vid} overlaps with ${volEvents[j].code} on ${volEvents[i].date}.`
          );
          addViolation(
            volEvents[j]._id,
            `Volunteer ${vol?.code || vid} overlaps with ${volEvents[i].code} on ${volEvents[j].date}.`
          );
        }
      }
    }
  }

  // 4. Budget check (total operating cost of non-cancelled events <= revised budget)
  const totalSpending = nonCancelled.reduce((sum, ev) => sum + getEventCost(ev), 0);
  const budgetExceeded = totalSpending > revisedBudget;
  const budgetOverrun = Math.max(0, totalSpending - revisedBudget);

  // 5. Evaluate per-event feasibility & strict completion credit
  const eventChecks = events.map((ev) => {
    const violations = violationsByEvent.get(String(ev._id)) || [];
    const feasible = ev.status === 'Cancelled' ? true : violations.length === 0 && !budgetExceeded;
    const hardFeasible = ev.status === 'Cancelled' ? true : violations.length === 0;
    const validCompleted = ev.status === 'Completed' && hardFeasible && !budgetExceeded;
    return {
      eventId: String(ev._id),
      code: ev.code,
      title: ev.title,
      status: ev.status,
      feasible: hardFeasible,
      budgetOk: !budgetExceeded,
      validCompleted,
      violations,
    };
  });

  const completedEvents = events.filter((e) => e.status === 'Completed').length;
  const validCompletedEvents = eventChecks.filter((c) => c.validCompleted).length;
  const infeasibleCompletedEvents = eventChecks
    .filter((c) => c.status === 'Completed' && !c.validCompleted)
    .map((c) => ({ code: c.code, title: c.title, violations: c.violations }));

  const totalHardViolations =
    venueCapacityViolations +
    closedVenueViolations +
    staffingShortages +
    volunteerShiftViolations +
    volunteerOverlapConflicts +
    venueScheduleConflicts +
    speakerViolations +
    (budgetExceeded ? 1 : 0);

  return {
    isValid: totalHardViolations === 0,
    totalHardViolations,
    revisedBudget,
    totalSpending,
    remainingFunds: revisedBudget - totalSpending,
    budgetExceeded,
    budgetOverrun,
    completedEvents,
    validCompletedEvents,
    infeasibleCompletedEvents,
    checks: {
      venueCapacityOk: venueCapacityViolations === 0,
      closedVenuesOk: closedVenueViolations === 0,
      staffingOk: staffingShortages === 0,
      volunteerShiftsOk: volunteerShiftViolations === 0,
      volunteerOverlapsOk: volunteerOverlapConflicts === 0,
      scheduleConflictsOk: venueScheduleConflicts === 0,
      speakersOk: speakerViolations === 0,
      budgetOk: !budgetExceeded,
    },
    counts: {
      venueCapacityViolations,
      closedVenueViolations,
      staffingShortages,
      volunteerShiftViolations,
      volunteerOverlapConflicts,
      venueScheduleConflicts,
      speakerViolations,
    },
    volunteerOverlapPairs,
    eventChecks,
    violationsByEvent: Object.fromEntries(violationsByEvent.entries()),
  };
}

export async function validateCurrentSchedule() {
  const [settings, venues, volunteers, events] = await Promise.all([
    getOrCreateSettings(),
    Venue.find().lean(),
    Volunteer.find().lean(),
    Event.find().lean(),
  ]);
  return validateScheduleState({ settings, venues, volunteers, events });
}
