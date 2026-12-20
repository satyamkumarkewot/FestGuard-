import mongoose from 'mongoose';
import Venue from '../models/Venue.js';
import Event from '../models/Event.js';
import { runCrisisScan } from '../services/crisisEngine.js';
import { createWithUniqueCode, safeRunCrisisScan } from '../utils/codeGen.js';

export async function listVenues(req, res, next) {
  try {
    const { status, search } = req.query;
    const filter = {};
    if (status && status !== 'All') filter.status = status;
    if (search) {
      const q = String(search).trim();
      filter.$or = [
        { name: { $regex: q, $options: 'i' } },
        { code: { $regex: q, $options: 'i' } },
        { location: { $regex: q, $options: 'i' } },
      ];
    }

    const [venues, events] = await Promise.all([
      Venue.find(filter).sort({ code: 1 }).lean(),
      Event.find({ status: { $ne: 'Cancelled' } }).lean(),
    ]);

    const enriched = venues.map((v) => {
      const booked = events.filter(
        (e) =>
          (e.venueRef && String(e.venueRef) === String(v._id)) ||
          (e.venue || '').trim().toLowerCase() === v.name.trim().toLowerCase()
      );
      const maxAttendance = booked.reduce((m, e) => Math.max(m, Number(e.expectedAttendance) || 0), 0);
      const capacityExceeded = booked.some((e) => Number(e.expectedAttendance) > Number(v.capacity));
      return {
        ...v,
        bookedEventsCount: booked.length,
        bookedEvents: booked.map((e) => ({
          _id: e._id,
          code: e.code,
          title: e.title,
          date: e.date,
          startTime: e.startTime,
          endTime: e.endTime,
          expectedAttendance: e.expectedAttendance,
          status: e.status,
          priority: e.priority,
        })),
        maxAttendance,
        peakFillPct: v.capacity > 0 ? Math.round((maxAttendance / v.capacity) * 100) : 0,
        capacityExceeded,
      };
    });

    res.json(enriched);
  } catch (err) {
    next(err);
  }
}

export async function createVenue(req, res, next) {
  try {
    const { code, name, capacity, type, status, hourlyOperatingCost, facilities, location, notes } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Venue name is required.' });
    }
    const cap = Number(capacity);
    if (Number.isNaN(cap) || cap < 1) {
      return res.status(400).json({ message: 'Venue capacity must be at least 1.' });
    }
    const cost = Number(hourlyOperatingCost ?? 2000);
    if (Number.isNaN(cost) || cost < 0) {
      return res.status(400).json({ message: 'Hourly operating cost cannot be negative.' });
    }

    const trimmedCode = code ? String(code).trim().toUpperCase() : '';

    const cleanFacilities = Array.isArray(facilities)
      ? facilities.map((f) => String(f).trim()).filter(Boolean)
      : String(facilities || '')
          .split(',')
          .map((f) => f.trim())
          .filter(Boolean);

    const created = await createWithUniqueCode(Venue, 'VEN', trimmedCode, (venCode) => ({
      code: venCode,
      name: String(name).trim(),
      capacity: cap,
      type: type || 'Hall',
      status: status || 'Available',
      hourlyOperatingCost: cost,
      facilities: cleanFacilities,
      location: String(location || 'Main Campus').trim(),
      notes: String(notes || '').trim(),
    }));
    await safeRunCrisisScan(runCrisisScan, 'createVenue');
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function updateVenue(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid venue ID.' });
    }
    const venue = await Venue.findById(req.params.id);
    if (!venue) return res.status(404).json({ message: 'Venue not found.' });

    const fields = ['code', 'name', 'capacity', 'type', 'status', 'hourlyOperatingCost', 'facilities', 'location', 'closedReason', 'notes'];
    for (const f of fields) {
      if (req.body[f] === undefined) continue;
      if (f === 'facilities') {
        venue[f] = Array.isArray(req.body[f])
          ? req.body[f].map((s) => String(s).trim()).filter(Boolean)
          : String(req.body[f] || '')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);
      } else if (f === 'capacity') {
        const cap = Number(req.body[f]);
        if (Number.isNaN(cap) || cap < 1) {
          return res.status(400).json({ message: 'Venue capacity must be at least 1.' });
        }
        venue[f] = cap;
      } else if (f === 'hourlyOperatingCost') {
        const cost = Number(req.body[f]);
        if (Number.isNaN(cost) || cost < 0) {
          return res.status(400).json({ message: 'Hourly operating cost cannot be negative.' });
        }
        venue[f] = cost;
      } else if (f === 'code') {
        if (String(req.body[f]).trim()) venue[f] = String(req.body[f]).trim().toUpperCase();
      } else if (f === 'name') {
        if (!String(req.body[f]).trim()) return res.status(400).json({ message: 'Venue name cannot be empty.' });
        venue[f] = String(req.body[f]).trim();
      } else {
        venue[f] = req.body[f];
      }
    }
    if (venue.status === 'Closed' && !venue.closedAt) venue.closedAt = new Date();
    if (venue.status === 'Available') {
      venue.closedAt = null;
      venue.closedReason = '';
    }
    await venue.save();

    await Event.updateMany(
      { venueRef: venue._id },
      { $set: { venue: venue.name, venueCapacity: venue.capacity } }
    );
    await safeRunCrisisScan(runCrisisScan, 'updateVenue');
    res.json(venue);
  } catch (err) {
    next(err);
  }
}

export async function toggleVenueStatus(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid venue ID.' });
    }
    const { status, closedReason } = req.body;
    if (!['Available', 'Closed'].includes(status)) {
      return res.status(400).json({ message: 'Status must be Available or Closed.' });
    }
    const venue = await Venue.findById(req.params.id);
    if (!venue) return res.status(404).json({ message: 'Venue not found.' });
    venue.status = status;
    venue.closedReason = status === 'Closed' ? closedReason || 'Closed by administrator' : '';
    venue.closedAt = status === 'Closed' ? new Date() : null;
    await venue.save();
    await safeRunCrisisScan(runCrisisScan, 'toggleVenueStatus');
    res.json(venue);
  } catch (err) {
    next(err);
  }
}

export async function deleteVenue(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid venue ID.' });
    }
    const venue = await Venue.findByIdAndDelete(req.params.id);
    if (!venue) return res.status(404).json({ message: 'Venue not found.' });
    await Event.updateMany({ venueRef: venue._id }, { $set: { venueRef: null } });
    await safeRunCrisisScan(runCrisisScan, 'deleteVenue');
    res.json({ message: `Venue ${venue.name} deleted.` });
  } catch (err) {
    next(err);
  }
}
