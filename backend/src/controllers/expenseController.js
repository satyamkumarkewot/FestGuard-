import Expense, { EXPENSE_CATEGORIES } from '../models/Expense.js';
import Event from '../models/Event.js';
import { getOrCreateSettings, runCrisisScan } from '../services/crisisEngine.js';

async function syncEventOperatingCost(eventId) {
  if (!eventId) return;
  const ev = await Event.findById(eventId);
  if (!ev || ev.status === 'Cancelled') return;
  const linked = await Expense.find({ event: ev._id }).lean();
  if (linked.length > 0) {
    ev.operatingCost = linked.reduce((s, e) => s + (Number(e.actualAmount) || 0), 0);
    await ev.save();
  }
}

export async function listExpenses(req, res, next) {
  try {
    const { category, paymentStatus, eventId, search } = req.query;
    const filter = {};
    if (category && category !== 'All') filter.category = category;
    if (paymentStatus && paymentStatus !== 'All') filter.paymentStatus = paymentStatus;
    if (eventId === 'general') filter.event = null;
    else if (eventId && eventId !== 'All') filter.event = eventId;
    if (search) {
      const q = String(search).trim();
      filter.$or = [
        { title: { $regex: q, $options: 'i' } },
        { vendor: { $regex: q, $options: 'i' } },
        { category: { $regex: q, $options: 'i' } },
      ];
    }

    const [expenses, settings, allExpenses] = await Promise.all([
      Expense.find(filter)
        .populate('event', 'code title type plannedBudget operatingCost status')
        .sort({ expenseDate: -1, createdAt: -1 })
        .lean(),
      getOrCreateSettings(),
      Expense.find().lean(),
    ]);

    const initialBudget = Number(settings.initialBudget) || 500000;
    const totalBudget = Number(settings.revisedBudget ?? settings.totalBudget) || 500000;
    const totalActual = allExpenses.reduce((s, e) => s + (Number(e.actualAmount) || 0), 0);
    const totalPlanned = allExpenses.reduce((s, e) => s + (Number(e.plannedAmount) || 0), 0);
    const remainingBudget = totalBudget - totalActual;
    const utilizationPct = totalBudget > 0 ? Math.round((totalActual / totalBudget) * 1000) / 10 : 0;

    res.json({
      categories: EXPENSE_CATEGORIES,
      summary: {
        initialBudget,
        totalBudget,
        revisedBudget: totalBudget,
        totalPlanned,
        totalActual,
        variance: totalActual - totalPlanned,
        remainingBudget,
        utilizationPct,
        warningThreshold: settings.lowBudgetWarningPct,
        criticalThreshold: settings.lowBudgetCriticalPct,
        overdueCount: allExpenses.filter((e) => e.paymentStatus === 'Overdue').length,
      },
      items: expenses,
    });
  } catch (err) {
    next(err);
  }
}

export async function createExpense(req, res, next) {
  try {
    const { title, event, category, plannedAmount, actualAmount, vendor, paymentStatus, expenseDate, isCritical, notes } = req.body;
    const planned = Number(plannedAmount);
    const actual = Number(actualAmount);
    if (Number.isNaN(planned) || planned < 0 || Number.isNaN(actual) || actual < 0) {
      return res.status(400).json({ message: 'Planned and actual amounts must be non-negative numbers.' });
    }
    if (event) {
      const evExists = await Event.exists({ _id: event });
      if (!evExists) return res.status(400).json({ message: 'Selected event does not exist.' });
    }
    const created = await Expense.create({
      title,
      event: event || null,
      category,
      plannedAmount: planned,
      actualAmount: actual,
      vendor,
      paymentStatus,
      expenseDate,
      isCritical: Boolean(isCritical),
      notes,
      createdBy: req.user?._id || null,
    });
    if (event) await syncEventOperatingCost(event);
    await runCrisisScan();
    const populated = await Expense.findById(created._id).populate('event', 'code title type plannedBudget operatingCost status');
    res.status(201).json(populated);
  } catch (err) {
    next(err);
  }
}

export async function updateExpense(req, res, next) {
  try {
    const exp = await Expense.findById(req.params.id);
    if (!exp) return res.status(404).json({ message: 'Expense not found.' });

    const prevEventId = exp.event ? String(exp.event) : null;
    const fields = ['title', 'event', 'category', 'plannedAmount', 'actualAmount', 'vendor', 'paymentStatus', 'expenseDate', 'isCritical', 'notes'];
    for (const f of fields) {
      if (req.body[f] !== undefined) {
        if (f === 'event') exp[f] = req.body[f] || null;
        else if (f === 'plannedAmount' || f === 'actualAmount') {
          const val = Number(req.body[f]);
          if (Number.isNaN(val) || val < 0) {
            return res.status(400).json({ message: `${f} must be a non-negative number.` });
          }
          exp[f] = val;
        } else exp[f] = req.body[f];
      }
    }
    await exp.save();
    if (prevEventId) await syncEventOperatingCost(prevEventId);
    if (exp.event && String(exp.event) !== prevEventId) await syncEventOperatingCost(exp.event);
    await runCrisisScan();
    const populated = await Expense.findById(exp._id).populate('event', 'code title type plannedBudget operatingCost status');
    res.json(populated);
  } catch (err) {
    next(err);
  }
}

export async function deleteExpense(req, res, next) {
  try {
    const exp = await Expense.findByIdAndDelete(req.params.id);
    if (!exp) return res.status(404).json({ message: 'Expense not found.' });
    if (exp.event) await syncEventOperatingCost(exp.event);
    await runCrisisScan();
    res.json({ message: 'Expense deleted.' });
  } catch (err) {
    next(err);
  }
}
