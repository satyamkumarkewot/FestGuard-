import Venue from '../models/Venue.js';
import Event from '../models/Event.js';
import { runCrisisScan } from '../services/crisisEngine.js';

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
    let venCode = code ? String(code).trim().toUpperCase() : null;
    if (!venCode) {
      const count = await Venue.countDocuments();
      venCode = `VEN-${String(count + 1).padStart(2, '0')}`;
      while (await Venue.exists({ code: venCode })) {
        venCode = `VEN-${Math.floor(100 + Math.random() * 899)}`;
      }
    }
    const cleanFacilities = Array.isArray(facilities)
      ? facilities.map((f) => String(f).trim()).filter(Boolean)
      : String(facilities || '')
          .split(',')
          .map((f) => f.trim())
          .filter(Boolean);

    const created = await Venue.create({
      code: venCode,
      name,
      capacity: Number(capacity) || 100,
      type: type || 'Hall',
      status: status || 'Available',
      hourlyOperatingCost: Number(hourlyOperatingCost) || 2000,
      facilities: cleanFacilities,
      location: location || 'Main Campus',
      notes: notes || '',
    });
    await runCrisisScan();
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function updateVenue(req, res, next) {
  try {
    const venue = await Venue.findById(req.params.id);
    if (!venue) return res.status(404).json({ message: 'Venue not found.' });

    const fields = ['code', 'name', 'capacity', 'type', 'status', 'hourlyOperatingCost', 'facilities', 'location', 'closedReason', 'notes'];
    for (const f of fields) {
      if (req.body[f] !== undefined) {
        if (f === 'facilities') {
          venue[f] = Array.isArray(req.body[f])
            ? req.body[f].map((s) => String(s).trim()).filter(Boolean)
            : String(req.body[f] || '')
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);
        } else if (f === 'capacity' || f === 'hourlyOperatingCost') {
          venue[f] = Number(req.body[f]) || 0;
        } else {
          venue[f] = req.body[f];
        }
      }
    }
    if (venue.status === 'Closed' && !venue.closedAt) venue.closedAt = new Date();
    if (venue.status === 'Available') {
      venue.closedAt = null;
      venue.closedReason = '';
    }
    await venue.save();

    // Sync cached venueCapacity/name on linked events
    await Event.updateMany(
      { venueRef: venue._id },
      { $set: { venue: venue.name, venueCapacity: venue.capacity } }
    );
    await runCrisisScan();
    res.json(venue);
  } catch (err) {
    next(err);
  }
}

export async function toggleVenueStatus(req, res, next) {
  try {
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
    await runCrisisScan();
    res.json(venue);
  } catch (err) {
    next(err);
  }
}

export async function deleteVenue(req, res, next) {
  try {
    const venue = await Venue.findByIdAndDelete(req.params.id);
    if (!venue) return res.status(404).json({ message: 'Venue not found.' });
    await Event.updateMany({ venueRef: venue._id }, { $set: { venueRef: null } });
    await runCrisisScan();
    res.json({ message: `Venue ${venue.name} deleted.` });
  } catch (err) {
    next(err);
  }
}
