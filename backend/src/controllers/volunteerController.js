import mongoose from 'mongoose';
import Volunteer from '../models/Volunteer.js';
import Event from '../models/Event.js';
import { analyzeVolunteers, runCrisisScan } from '../services/crisisEngine.js';
import { createWithUniqueCode, safeRunCrisisScan } from '../utils/codeGen.js';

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
    const {
      code,
      name,
      email,
      phone,
      department,
      role,
      skills,
      availability,
      availableDays,
      maxHours,
      shiftStart,
      shiftEnd,
      notes,
    } = req.body;

    if (!name || !String(name).trim() || !email || !String(email).trim() || !department || !String(department).trim() || !role || !String(role).trim()) {
      return res.status(400).json({ message: 'Name, email, department, and role are required.' });
    }
    const cleanEmail = String(email).trim().toLowerCase();
    const existingEmail = await Volunteer.exists({ email: cleanEmail });
    if (existingEmail) {
      return res.status(409).json({ message: `Volunteer with email "${cleanEmail}" already exists.` });
    }

    const trimmedCode = code ? String(code).trim().toUpperCase() : '';

    const cleanSkills = Array.isArray(skills)
      ? skills.map((s) => String(s).trim()).filter(Boolean)
      : String(skills || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

    const hours = Number(maxHours ?? 12);
    if (Number.isNaN(hours) || hours < 1 || hours > 48) {
      return res.status(400).json({ message: 'Max duty hours must be between 1 and 48.' });
    }

    const created = await createWithUniqueCode(Volunteer, 'VOL', trimmedCode, (volCode) => ({
      code: volCode,
      name: String(name).trim(),
      email: cleanEmail,
      phone: String(phone || '').trim(),
      department: String(department).trim(),
      role: String(role).trim(),
      skills: cleanSkills,
      availability: availability || 'Available',
      availableDays: Array.isArray(availableDays) && availableDays.length ? availableDays : undefined,
      maxHours: hours,
      shiftStart: shiftStart && /^\d{2}:\d{2}$/.test(shiftStart) ? shiftStart : '08:00',
      shiftEnd: shiftEnd && /^\d{2}:\d{2}$/.test(shiftEnd) ? shiftEnd : '22:00',
      notes: String(notes || '').trim(),
    }));
    await safeRunCrisisScan(runCrisisScan, 'createVolunteer');
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function updateVolunteer(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid volunteer ID.' });
    }
    const vol = await Volunteer.findById(req.params.id);
    if (!vol) return res.status(404).json({ message: 'Volunteer not found.' });

    const fields = ['code', 'name', 'email', 'phone', 'department', 'role', 'skills', 'availability', 'availableDays', 'maxHours', 'shiftStart', 'shiftEnd', 'notes'];
    for (const f of fields) {
      if (req.body[f] === undefined) continue;
      if (f === 'skills') {
        vol[f] = Array.isArray(req.body[f])
          ? req.body[f].map((s) => String(s).trim()).filter(Boolean)
          : String(req.body[f] || '')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);
      } else if (f === 'maxHours') {
        const hours = Number(req.body[f]);
        if (Number.isNaN(hours) || hours < 1 || hours > 48) {
          return res.status(400).json({ message: 'Max duty hours must be between 1 and 48.' });
        }
        vol[f] = hours;
      } else if (f === 'email') {
        vol[f] = String(req.body[f]).trim().toLowerCase();
      } else if (f === 'code') {
        if (String(req.body[f]).trim()) vol[f] = String(req.body[f]).trim().toUpperCase();
      } else if (f === 'shiftStart' || f === 'shiftEnd') {
        if (req.body[f] && /^\d{2}:\d{2}$/.test(req.body[f])) vol[f] = req.body[f];
      } else {
        vol[f] = req.body[f];
      }
    }
    await vol.save();
    await safeRunCrisisScan(runCrisisScan, 'updateVolunteer');
    res.json(vol);
  } catch (err) {
    next(err);
  }
}

export async function deleteVolunteer(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid volunteer ID.' });
    }
    const vol = await Volunteer.findByIdAndDelete(req.params.id);
    if (!vol) return res.status(404).json({ message: 'Volunteer not found.' });
    await Event.updateMany(
      { assignedVolunteers: vol._id },
      { $pull: { assignedVolunteers: vol._id } }
    );
    await safeRunCrisisScan(runCrisisScan, 'deleteVolunteer');
    res.json({ message: `Volunteer ${vol.name} removed.` });
  } catch (err) {
    next(err);
  }
}
