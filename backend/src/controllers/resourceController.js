import Resource, { RESOURCE_CATEGORIES } from '../models/Resource.js';
import Event from '../models/Event.js';
import { analyzeResources, runCrisisScan } from '../services/crisisEngine.js';

export async function listResources(req, res, next) {
  try {
    const { category, condition, search } = req.query;
    const filter = {};
    if (category && category !== 'All') filter.category = category;
    if (condition && condition !== 'All') filter.condition = condition;
    if (search) {
      const q = String(search).trim();
      filter.$or = [
        { name: { $regex: q, $options: 'i' } },
        { code: { $regex: q, $options: 'i' } },
        { location: { $regex: q, $options: 'i' } },
      ];
    }

    const [resources, events] = await Promise.all([
      Resource.find(filter).sort({ code: 1 }).lean(),
      Event.find().lean(),
    ]);

    const analysis = analyzeResources(resources, events);
    const enriched = resources.map((r) => ({
      ...r,
      usage: analysis.get(String(r._id)) || {
        allocations: [],
        totalEventsUsing: 0,
        totalAllocatedSum: 0,
        peakConcurrent: 0,
        peakDate: null,
        peakWindow: null,
        peakEvents: [],
        availableAtPeak: r.totalQuantity,
        shortage: 0,
        peakUtilizationPct: 0,
        hasDoubleBooking: false,
        hasMaintenanceConflict: false,
      },
    }));

    res.json({ categories: RESOURCE_CATEGORIES, items: enriched });
  } catch (err) {
    next(err);
  }
}

export async function createResource(req, res, next) {
  try {
    const { code, name, category, totalQuantity, unit, costPerUnit, condition, location, notes } = req.body;
    let resCode = code ? String(code).trim().toUpperCase() : null;
    if (!resCode) {
      const count = await Resource.countDocuments();
      resCode = `RES-${String(count + 1).padStart(2, '0')}`;
      while (await Resource.exists({ code: resCode })) {
        resCode = `RES-${Math.floor(100 + Math.random() * 899)}`;
      }
    }
    const created = await Resource.create({
      code: resCode,
      name,
      category,
      totalQuantity: Number(totalQuantity) || 0,
      unit: unit || 'units',
      costPerUnit: Number(costPerUnit) || 0,
      condition: condition || 'Good',
      location: location || 'Central Store Room',
      notes,
    });
    await runCrisisScan();
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function updateResource(req, res, next) {
  try {
    const resource = await Resource.findById(req.params.id);
    if (!resource) return res.status(404).json({ message: 'Resource not found.' });

    const fields = ['code', 'name', 'category', 'totalQuantity', 'unit', 'costPerUnit', 'condition', 'location', 'notes'];
    for (const f of fields) {
      if (req.body[f] !== undefined) {
        resource[f] = f === 'totalQuantity' || f === 'costPerUnit' ? Number(req.body[f]) || 0 : req.body[f];
      }
    }
    await resource.save();
    await runCrisisScan();
    res.json(resource);
  } catch (err) {
    next(err);
  }
}

export async function deleteResource(req, res, next) {
  try {
    const resource = await Resource.findByIdAndDelete(req.params.id);
    if (!resource) return res.status(404).json({ message: 'Resource not found.' });
    await Event.updateMany(
      { 'resourceAllocations.resource': resource._id },
      { $pull: { resourceAllocations: { resource: resource._id } } }
    );
    await runCrisisScan();
    res.json({ message: `Resource ${resource.name} deleted.` });
  } catch (err) {
    next(err);
  }
}
