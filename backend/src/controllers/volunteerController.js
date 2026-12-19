import Volunteer from '../models/Volunteer.js';
import Event from '../models/Event.js';
import { analyzeVolunteers, runCrisisScan } from '../services/crisisEngine.js';

export async function listVolunteers(req, res, next) {
  try {
    const { availability, search } = req.query;
    const filter = {};
    if (availability && availability !== 'All') filter.availability = availability;
    if (search) {
      const q = String(search).trim();
      filter.$or = [
        { name: { $regex: q, $options: 'i' } },
        { code: { $regex: q, $options: 'i' } },
        { role: { $regex: q, $options: 'i' } },
        { department: { $regex: q, $options: 'i' } },
      ];
    }

    const [volunteers, events] = await Promise.all([
      Volunteer.find(filter).sort({ code: 1 }).lean(),
      Event.find().lean(),
    ]);

    const analysis = analyzeVolunteers(volunteers, events);
    const enriched = volunteers.map((v) => ({
      ...v,
      workload: analysis.get(String(v._id)) || {
        assignedEvents: [],
        assignedCount: 0,
        totalHours: 0,
        utilizationPct: 0,
        overloaded: false,
        unavailableAssigned: false,
        conflicts: [],
        dayMismatches: [],
      },
    }));

    res.json(enriched);
  } catch (err) {
    next(err);
  }
}

export async function createVolunteer(req, res, next) {
  try {
    const { code, name, email, phone, department, role, skills, availability, availableDays, maxHours, notes } = req.body;
    let volCode = code ? String(code).trim().toUpperCase() : null;
    if (!volCode) {
      const count = await Volunteer.countDocuments();
      volCode = `VOL-${String(count + 1).padStart(2, '0')}`;
      while (await Volunteer.exists({ code: volCode })) {
        volCode = `VOL-${Math.floor(100 + Math.random() * 899)}`;
      }
    }
    const cleanSkills = Array.isArray(skills)
      ? skills.map((s) => String(s).trim()).filter(Boolean)
      : String(skills || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

    const created = await Volunteer.create({
      code: volCode,
      name,
      email,
      phone,
      department,
      role,
      skills: cleanSkills,
      availability: availability || 'Available',
      availableDays: Array.isArray(availableDays) && availableDays.length ? availableDays : undefined,
      maxHours: Number(maxHours) || 12,
      notes,
    });
    await runCrisisScan();
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function updateVolunteer(req, res, next) {
  try {
    const vol = await Volunteer.findById(req.params.id);
    if (!vol) return res.status(404).json({ message: 'Volunteer not found.' });

    const fields = ['code', 'name', 'email', 'phone', 'department', 'role', 'skills', 'availability', 'availableDays', 'maxHours', 'notes'];
    for (const f of fields) {
      if (req.body[f] !== undefined) {
        if (f === 'skills') {
          vol[f] = Array.isArray(req.body[f])
            ? req.body[f].map((s) => String(s).trim()).filter(Boolean)
            : String(req.body[f] || '')
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);
        } else if (f === 'maxHours') {
          vol[f] = Number(req.body[f]) || 12;
        } else {
          vol[f] = req.body[f];
        }
      }
    }
    await vol.save();
    await runCrisisScan();
    res.json(vol);
  } catch (err) {
    next(err);
  }
}

export async function deleteVolunteer(req, res, next) {
  try {
    const vol = await Volunteer.findByIdAndDelete(req.params.id);
    if (!vol) return res.status(404).json({ message: 'Volunteer not found.' });
    await Event.updateMany(
      { assignedVolunteers: vol._id },
      { $pull: { assignedVolunteers: vol._id } }
    );
    await runCrisisScan();
    res.json({ message: `Volunteer ${vol.name} removed.` });
  } catch (err) {
    next(err);
  }
}
