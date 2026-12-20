import ChangeLog from '../models/ChangeLog.js';
import Disruption from '../models/Disruption.js';
import ScheduleRevision from '../models/ScheduleRevision.js';
import { validateCurrentSchedule } from '../services/constraintValidator.js';
import { resetOfficialScenarioData } from '../services/demoScenarioSeeder.js';
import {
  evaluateAlternativeVenues,
  generateBaselineSchedule,
  processDisruption,
  runNextOfficialDemoStep,
} from '../services/schedulerEngine.js';
import { computeCaseScore } from '../services/scoringEngine.js';

export async function buildBaseline(req, res, next) {
  try {
    const revision = await generateBaselineSchedule();
    res.json({
      message: 'Baseline feasible schedule (#0) generated and persisted.',
      revision,
    });
  } catch (err) {
    next(err);
  }
}

export async function applyDisruption(req, res, next) {
  try {
    const { type, title, description, payload } = req.body;
    if (!['SpeakerCancelled', 'VenuesClosed', 'SponsorWithdrew'].includes(type)) {
      return res.status(400).json({
        message: 'Disruption type must be SpeakerCancelled, VenuesClosed, or SponsorWithdrew.',
      });
    }
    const result = await processDisruption({ type, title, description, payload });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function runDemoStep(req, res, next) {
  try {
    const result = await runNextOfficialDemoStep();
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function resetDemo(req, res, next) {
  try {
    const summary = await resetOfficialScenarioData({ adminUserId: req.user?._id || null });
    res.json({
      message: 'Reset complete: 5,000 attendees, 50 volunteers, 10 venues, 30 events, ₹5,00,000 budget.',
      ...summary,
    });
  } catch (err) {
    next(err);
  }
}

export async function listDisruptions(req, res, next) {
  try {
    const items = await Disruption.find().sort({ updateNumber: 1 }).lean();
    res.json(items);
  } catch (err) {
    next(err);
  }
}

export async function listRevisions(req, res, next) {
  try {
    const items = await ScheduleRevision.find().sort({ updateNumber: 1 }).lean();
    res.json(items);
  } catch (err) {
    next(err);
  }
}

export async function getRevisionByNumber(req, res, next) {
  try {
    const num = Number(req.params.updateNumber);
    const revision = await ScheduleRevision.findOne({ updateNumber: num }).lean();
    if (!revision) return res.status(404).json({ message: `Schedule revision #${num} not found.` });
    res.json(revision);
  } catch (err) {
    next(err);
  }
}

export async function listChangeLogs(req, res, next) {
  try {
    const { updateNumber, eventCode } = req.query;
    const filter = {};
    if (updateNumber && updateNumber !== 'All') filter.updateNumber = Number(updateNumber);
    if (eventCode && eventCode.trim()) filter.eventCode = { $regex: eventCode.trim(), $options: 'i' };
    const items = await ChangeLog.find(filter).sort({ updateNumber: 1, createdAt: 1 }).lean();
    res.json(items);
  } catch (err) {
    next(err);
  }
}

export async function getValidation(req, res, next) {
  try {
    const report = await validateCurrentSchedule();
    res.json(report);
  } catch (err) {
    next(err);
  }
}

export async function getScore(req, res, next) {
  try {
    const score = await computeCaseScore();
    res.json(score);
  } catch (err) {
    next(err);
  }
}

export async function findAlternativeVenue(req, res, next) {
  try {
    const result = await evaluateAlternativeVenues(req.body || {});
    res.json(result);
  } catch (err) {
    next(err);
  }
}
