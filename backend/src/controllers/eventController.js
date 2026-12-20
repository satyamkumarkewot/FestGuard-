import mongoose from 'mongoose';
import Event from '../models/Event.js';
import Expense from '../models/Expense.js';
import Venue from '../models/Venue.js';
import { runCrisisScan } from '../services/crisisEngine.js';
import { eventDurationHours, normalizeVenue } from '../utils/timeOverlap.js';
import { createWithUniqueCode, safeRunCrisisScan } from '../utils/codeGen.js';

async function resolveAndValidateVenue({ venueRef, venueName, expectedAttendance, status }) {
  let matched = null;
  if (venueRef && mongoose.isValidObjectId(venueRef)) {
    matched = await Venue.findById(venueRef).lean();
  }
  if (!matched && venueName && String(venueName).trim()) {
    const escaped = String(venueName).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    matched = await Venue.findOne({ name: new RegExp(`^${escaped}$`, 'i') }).lean();
  }
  if (!matched) {
    if (!venueName || !String(venueName).trim()) {
      return { error: 'Please select a venue for the event.' };
    }
    return { venueRef: null, venue: String(venueName).trim(), venueCapacity: 0, error: null };
  }
  if (status !== 'Cancelled' && status !== 'Completed' && matched.status === 'Closed') {
    return { error: `Venue "${matched.name}" (${matched.code}) is Closed. Select an Available venue.` };
  }
  if (status !== 'Cancelled' && Number(expectedAttendance) > Number(matched.capacity)) {
    return {
      error: `Capacity violation: event expects ${expectedAttendance} attendees, but "${matched.name}" (${matched.code}) holds only ${matched.capacity}.`,
    };
  }
  return {
    venueRef: matched._id,
    venue: matched.name,
    venueCapacity: matched.capacity,
    error: null,
  };
}

export async function listEvents(req, res, next) {
  try {
    const { type, status, search } = req.query;
    const filter = {};
    if (type && type !== 'All') filter.type = type;
    if (status && status !== 'All') filter.status = status;
    if (search) {
      const q = String(search).trim();
      filter.$or = [
        { title: { $regex: q, $options: 'i' } },
        { code: { $regex: q, $options: 'i' } },
        { venue: { $regex: q, $options: 'i' } },
      ];
    }

    const [events, expenses, venues] = await Promise.all([
      Event.find(filter)
        .populate('assignedVolunteers', 'code name role availability shiftStart shiftEnd')
        .populate('resourceAllocations.resource', 'code name unit totalQuantity condition')
        .sort({ date: 1, startTime: 1 })
        .lean(),
      Expense.find().lean(),
      Venue.find().lean(),
    ]);

    const venueById = new Map(venues.map((v) => [String(v._id), v]));
    const venueByName = new Map(venues.map((v) => [normalizeVenue(v.name), v]));

    const actualByEvent = new Map();
    const plannedByEvent = new Map();
    for (const exp of expenses) {
      if (!exp.event) continue;
      const k = String(exp.event);
      actualByEvent.set(k, (actualByEvent.get(k) || 0) + (Number(exp.actualAmount) || 0));
      plannedByEvent.set(k, (plannedByEvent.get(k) || 0) + (Number(exp.plannedAmount) || 0));
    }

    const enriched = events.map((ev) => {
      const venueObj = (ev.venueRef && venueById.get(String(ev.venueRef))) || venueByName.get(normalizeVenue(ev.venue));
      const actualSpent = actualByEvent.get(String(ev._id)) || (ev.status === 'Cancelled' ? 0 : Number(ev.operatingCost) || 0);
      const plannedExpenseSum = plannedByEvent.get(String(ev._id)) || 0;
      const budgetRemaining = (Number(ev.plannedBudget) || 0) - actualSpent;
      const budgetUtilizationPct =
        ev.plannedBudget > 0 ? Math.round((actualSpent / ev.plannedBudget) * 1000) / 10 : 0;
      return {
        ...ev,
        venueCapacity: venueObj?.capacity ?? ev.venueCapacity ?? 0,
        venueStatus: venueObj?.status ?? 'Available',
        durationHours: eventDurationHours(ev),
        actualSpent,
        plannedExpenseSum,
        budgetRemaining,
        budgetUtilizationPct,
        isOverBudget: actualSpent > (Number(ev.plannedBudget) || 0),
        volunteerShortage: Math.max(0, (ev.requiredVolunteers || 0) - (ev.assignedVolunteers || []).length),
      };
    });

    res.json(enriched);
  } catch (err) {
    next(err);
  }
}

export async function getEvent(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid event ID.' });
    }
    const event = await Event.findById(req.params.id)
      .populate('assignedVolunteers', 'code name role availability email shiftStart shiftEnd')
      .populate('resourceAllocations.resource', 'code name unit totalQuantity condition')
      .lean();
    if (!event) return res.status(404).json({ message: 'Event not found.' });
    const expenses = await Expense.find({ event: event._id }).sort({ expenseDate: -1 }).lean();
    res.json({ ...event, expenses });
  } catch (err) {
    next(err);
  }
}

export async function createEvent(req, res, next) {
  try {
    const {
      code,
      title,
      type,
      description,
      venue,
      venueRef,
      date,
      startTime,
      endTime,
      plannedBudget,
      operatingCost,
      requiredVolunteers,
      priority,
      status,
      speakerName,
      speakerRequired,
      speakerStatus,
      assignedVolunteers,
      resourceAllocations,
      expectedAttendance,
    } = req.body;

    if (!title || !String(title).trim()) {
      return res.status(400).json({ message: 'Event title is required.' });
    }
    if (!date || !startTime || !endTime) {
      return res.status(400).json({ message: 'Event date, start time, and end time are required.' });
    }
    if (startTime >= endTime) {
      return res.status(400).json({ message: 'End time must be after start time.' });
    }

    const pBudget = Number(plannedBudget ?? 0);
    const opCost = operatingCost !== undefined && operatingCost !== '' ? Number(operatingCost) : pBudget;
    const att = Number(expectedAttendance ?? 0);
    const reqVols = Number(requiredVolunteers ?? 0);
    if ([pBudget, opCost, att, reqVols].some((n) => Number.isNaN(n) || n < 0)) {
      return res.status(400).json({ message: 'Budget, operating cost, attendance, and volunteers cannot be negative.' });
    }

    const vCheck = await resolveAndValidateVenue({
      venueRef,
      venueName: venue,
      expectedAttendance: att,
      status: status || 'Planned',
    });
    if (vCheck.error) {
      return res.status(400).json({ message: vCheck.error });
    }

    const trimmedCode = code ? String(code).trim().toUpperCase() : '';

    const cleanVolunteers = Array.isArray(assignedVolunteers)
      ? assignedVolunteers.filter((id) => mongoose.isValidObjectId(id))
      : [];
    const cleanResources = Array.isArray(resourceAllocations)
      ? resourceAllocations.filter((r) => r && mongoose.isValidObjectId(r.resource) && Number(r.quantity) > 0)
      : [];

    const created = await createWithUniqueCode(Event, 'EVT', trimmedCode, (eventCode) => ({
      code: eventCode,
      title: String(title).trim(),
      type: type || 'Technical',
      description: String(description || '').trim(),
      venue: vCheck.venue,
      venueRef: vCheck.venueRef,
      venueCapacity: vCheck.venueCapacity,
      originalVenue: vCheck.venue,
      originalDate: date,
      originalStartTime: startTime,
      originalEndTime: endTime,
      date,
      startTime,
      endTime,
      plannedBudget: pBudget,
      operatingCost: opCost,
      requiredVolunteers: reqVols,
      priority: priority || 'Medium',
      status: status || 'Planned',
      isLocked: status === 'Completed',
      speakerName: String(speakerName || '').trim(),
      speakerRequired: Boolean(speakerRequired),
      speakerStatus: speakerRequired ? (speakerStatus || 'Confirmed') : 'Not Required',
      assignedVolunteers: cleanVolunteers,
      resourceAllocations: cleanResources,
      expectedAttendance: att,
    }));

    await safeRunCrisisScan(runCrisisScan, 'createEvent');

    const populated = await Event.findById(created._id)
      .populate('assignedVolunteers', 'code name role availability')
      .populate('resourceAllocations.resource', 'code name unit totalQuantity condition');

    res.status(201).json(populated);
  } catch (err) {
    next(err);
  }
}

export async function updateEvent(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid event ID.' });
    }
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found.' });

    const fields = [
      'code',
      'title',
      'type',
      'description',
      'venue',
      'venueRef',
      'venueCapacity',
      'date',
      'startTime',
      'endTime',
      'plannedBudget',
      'operatingCost',
      'requiredVolunteers',
      'priority',
      'status',
      'speakerName',
      'speakerRequired',
      'speakerStatus',
      'assignedVolunteers',
      'resourceAllocations',
      'expectedAttendance',
    ];
    for (const f of fields) {
      if (req.body[f] === undefined) continue;
      if (f === 'resourceAllocations' && Array.isArray(req.body[f])) {
        event[f] = req.body[f].filter((r) => r && mongoose.isValidObjectId(r.resource) && Number(r.quantity) > 0);
      } else if (f === 'assignedVolunteers' && Array.isArray(req.body[f])) {
        event[f] = req.body[f].filter((id) => mongoose.isValidObjectId(id));
      } else if (f === 'venueRef') {
        event[f] = req.body[f] && mongoose.isValidObjectId(req.body[f]) ? req.body[f] : null;
      } else if (f === 'plannedBudget' || f === 'operatingCost' || f === 'expectedAttendance' || f === 'requiredVolunteers') {
        const val = Number(req.body[f]);
        if (Number.isNaN(val) || val < 0) {
          return res.status(400).json({ message: `${f} cannot be negative.` });
        }
        event[f] = val;
      } else if (f === 'code') {
        if (String(req.body[f]).trim()) event[f] = String(req.body[f]).trim().toUpperCase();
      } else if (f === 'title') {
        if (!String(req.body[f]).trim()) return res.status(400).json({ message: 'Event title cannot be empty.' });
        event[f] = String(req.body[f]).trim();
      } else {
        event[f] = req.body[f];
      }
    }

    if (event.startTime >= event.endTime) {
      return res.status(400).json({ message: 'End time must be after start time.' });
    }

    if (req.body.venueRef !== undefined || req.body.venue !== undefined || req.body.expectedAttendance !== undefined) {
      const vCheck = await resolveAndValidateVenue({
        venueRef: req.body.venueRef !== undefined ? req.body.venueRef : event.venueRef,
        venueName: event.venue,
        expectedAttendance: event.expectedAttendance,
        status: event.status,
      });
      if (vCheck.error) {
        return res.status(400).json({ message: vCheck.error });
      }
      event.venueRef = vCheck.venueRef;
      event.venue = vCheck.venue;
      event.venueCapacity = vCheck.venueCapacity;
    }

    if (event.status === 'Completed') {
      event.isLocked = true;
    }

    await event.save();
    await safeRunCrisisScan(runCrisisScan, 'updateEvent');

    const populated = await Event.findById(event._id)
      .populate('assignedVolunteers', 'code name role availability')
      .populate('resourceAllocations.resource', 'code name unit totalQuantity condition');

    res.json(populated);
  } catch (err) {
    next(err);
  }
}

export async function deleteEvent(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid event ID.' });
    }
    const event = await Event.findByIdAndDelete(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found.' });
    await Expense.updateMany({ event: event._id }, { $set: { event: null } });
    await safeRunCrisisScan(runCrisisScan, 'deleteEvent');
    res.json({ message: `Event ${event.code} deleted.` });
  } catch (err) {
    next(err);
  }
}
