import Recommendation from '../models/Recommendation.js';
import { generateRecommendations, isGeminiConfigured } from '../services/recommendationEngine.js';

export async function listRecommendations(req, res, next) {
  try {
    const { status, category } = req.query;
    const filter = {};
    if (status && status !== 'All') filter.status = status;
    if (category && category !== 'All') filter.category = category;
    const items = await Recommendation.find(filter)
      .populate('alertId', 'title severity type status')
      .sort({ createdAt: -1 })
      .lean();

    const prioRank = { Critical: 0, High: 1, Medium: 2 };
    items.sort((a, b) => (prioRank[a.priority] ?? 9) - (prioRank[b.priority] ?? 9));

    res.json({
      geminiConfigured: isGeminiConfigured(),
      model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
      items,
    });
  } catch (err) {
    next(err);
  }
}

export async function generate(req, res, next) {
  try {
    const mode = req.body?.mode || 'auto';
    const result = await generateRecommendations(mode);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function updateRecommendationStatus(req, res, next) {
  try {
    const { status } = req.body;
    if (!['New', 'Accepted', 'Dismissed', 'Implemented'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status.' });
    }
    const rec = await Recommendation.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    );
    if (!rec) return res.status(404).json({ message: 'Recommendation not found.' });
    res.json(rec);
  } catch (err) {
    next(err);
  }
}

export async function deleteRecommendation(req, res, next) {
  try {
    const rec = await Recommendation.findByIdAndDelete(req.params.id);
    if (!rec) return res.status(404).json({ message: 'Recommendation not found.' });
    res.json({ message: 'Recommendation deleted.' });
  } catch (err) {
    next(err);
  }
}
