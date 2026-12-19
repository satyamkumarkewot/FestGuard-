import Event from '../models/Event.js';
import Expense from '../models/Expense.js';
import { runCrisisScan } from '../services/crisisEngine.js';
import { eventDurationHours } from '../utils/timeOverlap.js';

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

    const [events, expenses] = await Promise.all([
      Event.find(filter)
        .populate('assignedVolunteers', 'code name role availability')
        .populate('resourceAllocations.resource', 'code name unit totalQuantity condition')
        .sort({ date: 1, startTime: 1 })
        .lean(),
      Expense.find().lean(),
    ]);

    const actualByEvent = new Map();
    const plannedByEvent = new Map();
    for (const exp of expenses) {
      if (!exp.event) continue;
      const k = String(exp.event);
      actualByEvent.set(k, (actualByEvent.get(k) || 0) + (Number(exp.actualAmount) || 0));
      plannedByEvent.set(k, (plannedByEvent.get(k) || 0) + (Number(exp.plannedAmount) || 0));
    }

    const enriched = events.map((ev) => {
      const actualSpent = actualByEvent.get(String(ev._id)) || 0;
      const plannedExpenseSum = plannedByEvent.get(String(ev._id)) || 0;
      const budgetRemaining = (Number(ev.plannedBudget) || 0) - actualSpent;
      const budgetUtilizationPct =
        ev.plannedBudget > 0 ? Math.round((actualSpent / ev.plannedBudget) * 1000) / 10 : 0;
      return {
        ...ev,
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
    const event = await Event.findById(req.params.id)
      .populate('assignedVolunteers', 'code name role availability email')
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
      date,
      startTime,
      endTime,
      plannedBudget,
      requiredVolunteers,
      priority,
      status,
      assignedVolunteers,
      resourceAllocations,
      expectedAttendance,
    } = req.body;

    if (startTime >= endTime) {
      return res.status(400).json({ message: 'End time must be after start time.' });
    }

    let eventCode = code ? String(code).trim().toUpperCase() : null;
    if (!eventCode) {
      const count = await Event.countDocuments();
      eventCode = `EVT-${String(count + 1).padStart(2, '0')}`;
      // Ensure unique code
      while (await Event.exists({ code: eventCode })) {
        eventCode = `EVT-${Math.floor(100 + Math.random() * 899)}`;
      }
    }

    const cleanResources = Array.isArray(resourceAllocations)
      ? resourceAllocations.filter((r) => r && r.resource && Number(r.quantity) > 0)
      : [];

    const created = await Event.create({
      code: eventCode,
      title,
      type,
      description,
      venue,
      date,
      startTime,
      endTime,
      plannedBudget: Number(plannedBudget) || 0,
      requiredVolunteers: Number(requiredVolunteers) || 0,
      priority,
      status,
      assignedVolunteers: Array.isArray(assignedVolunteers) ? assignedVolunteers : [],
      resourceAllocations: cleanResources,
      expectedAttendance: Number(expectedAttendance) || 0,
    });

    await runCrisisScan();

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
      if (req.body[f] !== undefined) {
        if (f === 'resourceAllocations' && Array.isArray(req.body[f])) {
          event[f] = req.body[f].filter((r) => r && r.resource && Number(r.quantity) > 0);
        } else {
          event[f] = req.body[f];
        }
      }
    }

    if (event.startTime >= event.endTime) {
      return res.status(400).json({ message: 'End time must be after start time.' });
    }

    await event.save();
    await runCrisisScan();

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
    const event = await Event.findByIdAndDelete(req.params.id);
    if (!event) return res.status(404).json({ message: 'Event not found.' });
    // Unlink associated expenses so financial history remains intact
    await Expense.updateMany({ event: event._id }, { $set: { event: null } });
    await runCrisisScan();
    res.json({ message: `Event ${event.code} deleted.` });
  } catch (err) {
    next(err);
  }
}
