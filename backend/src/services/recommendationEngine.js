import Alert from '../models/Alert.js';
import Event from '../models/Event.js';
import Expense from '../models/Expense.js';
import Recommendation from '../models/Recommendation.js';
import Resource from '../models/Resource.js';
import Venue from '../models/Venue.js';
import Volunteer from '../models/Volunteer.js';
import { analyzeResources, analyzeVolunteers, getOrCreateSettings } from './crisisEngine.js';
import { eventsOverlap, formatINR } from '../utils/timeOverlap.js';

export function isGeminiConfigured() {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 10);
}

/**
 * Generates deterministic, data-backed recommendations using real database state.
 */
function buildRuleBasedRecommendations({ settings, events, expenses, volunteers, resources, venues, alerts }) {
  const recs = [];
  const volAnalysis = analyzeVolunteers(volunteers, events);
  const resAnalysis = analyzeResources(resources, events);

  const actualByEvent = new Map();
  for (const exp of expenses) {
    if (!exp.event) continue;
    const k = String(exp.event);
    actualByEvent.set(k, (actualByEvent.get(k) || 0) + (Number(exp.actualAmount) || 0));
  }

  const initialBudget = Number(settings.initialBudget) || 500000;
  const totalBudget = Number(settings.revisedBudget ?? settings.totalBudget) || 500000;
  const standaloneActual = expenses
    .filter((e) => !e.event)
    .reduce((s, e) => s + (Number(e.actualAmount) || 0), 0);
  const scheduleSpending = events
    .filter((e) => e.status !== 'Cancelled')
    .reduce((s, e) => s + (Number(e.operatingCost) || Number(e.plannedBudget) || 0), 0);
  const totalActual = scheduleSpending > 0
    ? scheduleSpending + standaloneActual
    : expenses.reduce((s, e) => s + (Number(e.actualAmount) || 0), 0);
  const utilizationPct = totalBudget > 0 ? (totalActual / totalBudget) * 100 : 0;

  if (totalBudget < initialBudget) {
    const cut = initialBudget - totalBudget;
    const lowPriorityEvents = events
      .filter((e) => e.status !== 'Cancelled' && e.status !== 'Completed' && (e.priority === 'Low' || e.priority === 'Medium'))
      .sort((a, b) => (Number(b.operatingCost) || 0) - (Number(a.operatingCost) || 0))
      .slice(0, 3);
    recs.push({
      fingerprint: 'rec:budget:sponsor-withdrawal',
      title: `Rebalance Schedule for ${formatINR(cut)} Sponsorship Reduction`,
      category: 'Budget Redistribution',
      priority: 'Critical',
      description: `Revised budget is ${formatINR(totalBudget)} (down from ${formatINR(initialBudget)}). Prioritize Critical/High events and review lower-priority operating costs or seek secondary sponsors.`,
      actionSteps: lowPriorityEvents.length
        ? lowPriorityEvents.map(
            (e) =>
              `Evaluate downsizing venue or pausing ${e.code} "${e.title}" (${e.priority} priority, ${formatINR(e.operatingCost || e.plannedBudget)}).`
          )
        : ['Pitch emergency micro-sponsorships to local vendors and freeze discretionary purchases.'],
      estimatedImpact: `Protects core festival events within ${formatINR(totalBudget)} ceiling`,
      source: 'Rule Engine',
    });
  }

  // Non-critical pending expenses candidates for savings
  const reducibleExpenses = expenses
    .filter((e) => !e.isCritical && (e.paymentStatus === 'Pending' || e.paymentStatus === 'Approved'))
    .sort((a, b) => b.actualAmount - a.actualAmount);

  // Surplus events (planned budget > spent + 4000, non-critical priority preferred)
  const surplusEvents = events
    .filter((e) => e.status !== 'Cancelled')
    .map((e) => {
      const spent = actualByEvent.get(String(e._id)) || 0;
      const surplus = (Number(e.plannedBudget) || 0) - spent;
      return { event: e, spent, surplus };
    })
    .filter((x) => x.surplus >= 4000)
    .sort((a, b) => b.surplus - a.surplus);

  // 1. Overall budget pressure recommendation
  if (utilizationPct >= settings.lowBudgetWarningPct) {
    const topReducible = reducibleExpenses.slice(0, 3);
    const potentialCut = topReducible.reduce((s, e) => s + Math.round(e.actualAmount * 0.25), 0);
    recs.push({
      fingerprint: 'rec:budget:overall-trim',
      title: 'Trim Non-Critical Pending Expenses to Restore Buffer',
      category: 'Expense Reduction',
      priority: utilizationPct >= settings.lowBudgetCriticalPct ? 'Critical' : 'High',
      description: `Festival spending is at ${utilizationPct.toFixed(1)}% (${formatINR(totalActual)} of ${formatINR(totalBudget)}). Applying a 25% cap on top non-critical pending items can unlock approximately ${formatINR(potentialCut)} in emergency reserve.`,
      actionSteps: topReducible.length
        ? topReducible.map(
            (e) =>
              `Review "${e.title}" (${e.category}, ${formatINR(e.actualAmount)}) — target ~${formatINR(e.actualAmount * 0.25)} reduction.`
          )
        : ['Freeze new discretionary marketing, decor, and hospitality purchases until core events finish.'],
      estimatedImpact: topReducible.length
        ? `Frees ~${formatINR(potentialCut)} (${((potentialCut / totalBudget) * 100).toFixed(1)}% of total budget)`
        : 'Protects remaining contingency buffer',
      source: 'Rule Engine',
    });
  }

  // 2. Alert-specific actionable recommendations
  for (const alert of alerts) {
    if (alert.type === 'Budget Overrun' && alert.entityType === 'Event') {
      const evId = alert.entityIds?.[0];
      const target = events.find((e) => String(e._id) === evId);
      const overrun = Number(alert.metrics?.overrun) || 0;
      const donor = surplusEvents.find((s) => String(s.event._id) !== evId && s.event.priority !== 'Critical');

      if (target && donor) {
        const shift = Math.min(overrun, Math.round(donor.surplus * 0.6));
        recs.push({
          alertId: alert._id,
          fingerprint: `rec:alert:${alert.fingerprint}`,
          title: `Redistribute ${formatINR(shift)} from ${donor.event.code} to ${target.code}`,
          category: 'Budget Redistribution',
          priority: alert.severity === 'Critical' ? 'Critical' : 'High',
          description: `${target.title} exceeded its budget by ${formatINR(overrun)}. Meanwhile, ${donor.event.title} (${donor.event.priority} priority) retains ${formatINR(donor.surplus)} in unspent planned allocation.`,
          actionSteps: [
            `Reallocate ${formatINR(shift)} from ${donor.event.code} (${donor.event.title}) planned cap to ${target.code} (${target.title}).`,
            `Audit remaining invoices on ${target.code} to prevent further scope creep.`,
            `Confirm with ${donor.event.type} coordinator that reduced cap covers essentials.`,
          ],
          estimatedImpact: `Covers ${Math.round((shift / Math.max(1, overrun)) * 100)}% of ${target.code} overrun without increasing total budget`,
          source: 'Rule Engine',
        });
      }
    }

    if (alert.type === 'Volunteer Shortage' && alert.entityType === 'Event') {
      const evId = alert.entityIds?.[0];
      const target = events.find((e) => String(e._id) === evId);
      if (target) {
        const candidates = volunteers
          .filter((v) => {
            if (v.availability === 'Unavailable') return false;
            if ((target.assignedVolunteers || []).some((id) => String(id) === String(v._id))) return false;
            const info = volAnalysis.get(String(v._id));
            if (!info) return false;
            const hasOverlap = info.assignedEvents.some(
              (ae) => ae.status !== 'Cancelled' && ae.status !== 'Completed' && eventsOverlap(ae, target)
            );
            return !hasOverlap;
          })
          .map((v) => ({ v, hours: volAnalysis.get(String(v._id))?.totalHours || 0 }))
          .sort((a, b) => a.hours - b.hours)
          .slice(0, 3);

        recs.push({
          alertId: alert._id,
          fingerprint: `rec:alert:${alert.fingerprint}`,
          title: `Assign Available Volunteers to ${target.code} ${target.title}`,
          category: 'Volunteer Reallocation',
          priority: alert.severity === 'Critical' ? 'Critical' : 'High',
          description: candidates.length
            ? `${target.title} needs ${alert.metrics?.gap || 1} more volunteer(s) on ${target.date} (${target.startTime}-${target.endTime}). Conflict-free volunteers with lowest workload were identified.`
            : `${target.title} needs ${alert.metrics?.gap || 1} more volunteer(s), and all current volunteers are occupied during that slot. Consider staggering start time or pulling a backup.`,
          actionSteps: candidates.length
            ? candidates.map(
                (c) => `Assign ${c.v.name} (${c.v.code}, ${c.v.role}, currently ${c.hours}h scheduled) to ${target.code}.`
              )
            : [
                `Shift ${target.code} start time by 60–90 minutes to free volunteers from adjacent events.`,
                `Request 1–2 temporary day-pass student helpers for ${target.date}.`,
              ],
          estimatedImpact: candidates.length
            ? `Closes staffing gap with zero scheduling conflicts`
            : `Eliminates understaffing risk during peak crowd`,
          source: 'Rule Engine',
        });
      }
    }

    if (alert.type === 'Volunteer Conflict' && alert.entityType === 'Volunteer') {
      const volId = alert.entityIds?.[0];
      const vol = volunteers.find((v) => String(v._id) === volId);
      const conflictEventId = alert.entityIds?.[2] || alert.entityIds?.[1];
      const targetEv = events.find((e) => String(e._id) === conflictEventId);

      if (vol) {
        const replacement = volunteers
          .filter((v) => {
            if (String(v._id) === volId || v.availability === 'Unavailable') return false;
            const info = volAnalysis.get(String(v._id));
            if (!targetEv || !info) return false;
            return !info.assignedEvents.some(
              (ae) => ae.status !== 'Cancelled' && ae.status !== 'Completed' && eventsOverlap(ae, targetEv)
            );
          })
          .sort((a, b) => (volAnalysis.get(String(a._id))?.totalHours || 0) - (volAnalysis.get(String(b._id))?.totalHours || 0))[0];

        recs.push({
          alertId: alert._id,
          fingerprint: `rec:alert:${alert.fingerprint}`,
          title: `Resolve Duty Conflict for ${vol.name}`,
          category: 'Volunteer Reallocation',
          priority: 'Critical',
          description: `${alert.message}`,
          actionSteps: [
            replacement && targetEv
              ? `Reassign ${replacement.name} (${replacement.code}, ${replacement.role}) to cover ${targetEv.code} (${targetEv.title}).`
              : `Split the shift between two available coordinators so neither event runs unattended.`,
            `Remove ${vol.name} from the overlapping slot and notify both event leads.`,
            vol.availability === 'Unavailable'
              ? `Update ${vol.name}'s roster status or confirm backup lead before event day.`
              : `Keep ${vol.name} workload below ${vol.maxHours}h cap.`,
          ],
          estimatedImpact: 'Prevents unattended event stations and volunteer burnout',
          source: 'Rule Engine',
        });
      }
    }

    if (alert.type === 'Resource Double Booking' || alert.type === 'Resource Shortage') {
      const resId = alert.entityIds?.[0];
      const res = resources.find((r) => String(r._id) === resId);
      if (res) {
        const alternatives = resources.filter(
          (r) =>
            String(r._id) !== resId &&
            r.category === res.category &&
            r.condition !== 'Maintenance' &&
            (resAnalysis.get(String(r._id))?.availableAtPeak || 0) > 0
        );
        const shortage = alert.metrics?.shortage || 1;
        recs.push({
          alertId: alert._id,
          fingerprint: `rec:alert:${alert.fingerprint}`,
          title: `Resolve ${res.name} Allocation Conflict`,
          category: 'Resource Optimization',
          priority: alert.severity === 'Critical' ? 'Critical' : 'Medium',
          description: `${alert.message}`,
          actionSteps: [
            alternatives.length
              ? `Substitute ${shortage} unit(s) using spare stock from ${alternatives[0].name} (${resAnalysis.get(String(alternatives[0]._id))?.availableAtPeak} ${alternatives[0].unit} available).`
              : `Rent ${shortage} additional ${res.unit} of ${res.name} externally (est. ${formatINR(shortage * Math.max(800, res.costPerUnit * 0.25))}/day).`,
            `Alternatively, stagger one overlapping event by 90 minutes to allow turnaround and reuse.`,
            res.condition === 'Maintenance'
              ? `Expedite repair ticket for ${res.name} or lock it out of active event bookings.`
              : `Confirm handover checklist between stage runners to prevent setup delay.`,
          ],
          estimatedImpact: `Eliminates ${shortage} ${res.unit} equipment deficit on peak day`,
          source: 'Rule Engine',
        });
      }
    }

    if (alert.type === 'Venue Closed' && alert.entityType === 'Event') {
      const evId = alert.entityIds?.[0];
      const target = events.find((e) => String(e._id) === evId);
      if (target) {
        const suitable = (venues || [])
          .filter((v) => v.status === 'Available' && v.capacity >= (target.expectedAttendance || 0))
          .sort((a, b) => a.capacity - b.capacity);
        const rejected = (venues || []).filter((v) => v.status === 'Available' && v.capacity < (target.expectedAttendance || 0));
        recs.push({
          alertId: alert._id,
          fingerprint: `rec:alert:${alert.fingerprint}`,
          title: `Relocate ${target.code} from Closed Venue`,
          category: 'Schedule Adjustment',
          priority: 'Critical',
          description: `${target.title} (${target.expectedAttendance} attendees) is in a closed venue. ${suitable.length ? `Smallest adequate open option: ${suitable[0].name} (cap ${suitable[0].capacity}).` : 'No open venue meets capacity.'}${rejected.length ? ` Excluded ${rejected.length} smaller venue(s) below ${target.expectedAttendance} capacity.` : ''}`,
          actionSteps: [
            suitable.length
              ? `Move ${target.code} to ${suitable[0].name} (${suitable[0].code}, capacity ${suitable[0].capacity}, ₹${suitable[0].hourlyOperatingCost}/hr).`
              : `Split into two smaller sessions or move to an alternate time slot.`,
            `Verify no booking overlap and confirm ${target.requiredVolunteers} shift-eligible volunteer(s).`,
            `Run Crisis Planner Update to persist the Change Log explanation.`,
          ],
          estimatedImpact: `Accommodates all ${target.expectedAttendance} attendees safely`,
          source: 'Rule Engine',
        });
      }
    }

    if (alert.type === 'Venue Capacity Exceeded' && alert.entityType === 'Event') {
      const evId = alert.entityIds?.[0];
      const target = events.find((e) => String(e._id) === evId);
      if (target) {
        const upgrades = (venues || [])
          .filter((v) => v.status === 'Available' && v.capacity >= (target.expectedAttendance || 0))
          .sort((a, b) => a.capacity - b.capacity);
        recs.push({
          alertId: alert._id,
          fingerprint: `rec:alert:${alert.fingerprint}`,
          title: `Upgrade Venue Capacity for ${target.code}`,
          category: 'Schedule Adjustment',
          priority: 'Critical',
          description: alert.message,
          actionSteps: upgrades.length
            ? upgrades.slice(0, 2).map((u) => `Upgrade to ${u.name} (${u.code}, capacity ${u.capacity}, ₹${u.hourlyOperatingCost}/hr).`)
            : [`Cap registrations at current venue capacity or split into two batches.`],
          estimatedImpact: 'Eliminates safety & overcrowding violation',
          source: 'Rule Engine',
        });
      }
    }

    if (alert.type === 'Speaker Cancelled' && alert.entityType === 'Event') {
      const evId = alert.entityIds?.[0];
      const target = events.find((e) => String(e._id) === evId);
      if (target) {
        const internalModerators = volunteers
          .filter((v) => v.availability !== 'Unavailable' && /tech lead|relations|director/i.test(v.role || ''))
          .slice(0, 2);
        recs.push({
          alertId: alert._id,
          fingerprint: `rec:alert:${alert.fingerprint}`,
          title: `Resolve Speaker Cancellation for ${target.code}`,
          category: 'Schedule Adjustment',
          priority: 'Critical',
          description: `${target.title} lost required speaker ${target.speakerName || ''}. Note: FestGuard does not invent external speaker availability; confirm any replacement manually before reinstating.`,
          actionSteps: [
            `Keep ${target.code} Cancelled or convert to a student panel/fireside chat if a confirmed faculty guest accepts.`,
            internalModerators.length
              ? `Possible internal moderator(s) on roster: ${internalModerators.map((m) => `${m.name} (${m.role})`).join(', ')}.`
              : `Check department faculty list for an available moderator.`,
            `Reallocate freed operating cost (${formatINR(target.operatingCost || target.plannedBudget)}) to festival contingency.`,
          ],
          estimatedImpact: `Frees ${formatINR(target.operatingCost || target.plannedBudget)} if cancelled; avoids empty keynote hall`,
          source: 'Rule Engine',
        });
      }
    }

    if (alert.type === 'Schedule Conflict') {
      recs.push({
        alertId: alert._id,
        fingerprint: `rec:alert:${alert.fingerprint}`,
        title: `Shift Time Slot or Move Venue for ${alert.metrics?.venue}`,
        category: 'Schedule Adjustment',
        priority: 'Critical',
        description: alert.message,
        actionSteps: [
          `Move the lower-priority event (${alert.metrics?.eventB || 'second event'}) to an available secondary venue (e.g., Seminar Hall B or Open Air Quad).`,
          `Alternatively, insert a 30-minute buffer between ${alert.metrics?.eventA} and ${alert.metrics?.eventB} for stage reset.`,
          `Republish the updated fest schedule and alert assigned volunteers.`,
        ],
        estimatedImpact: 'Prevents audience confusion and venue setup collisions',
        source: 'Rule Engine',
      });
    }
  }

  // Always provide a strategic recommendation when healthy
  if (recs.length === 0) {
    recs.push({
      fingerprint: 'rec:general:healthy',
      title: 'Maintain 10% Contingency Reserve Across Final Day',
      category: 'General Strategy',
      priority: 'Medium',
      description: 'No active critical crises detected. Maintain proactive monitoring of vendor invoices and last-day turnaround buffers.',
      actionSteps: [
        'Keep at least 10% of the total budget unallocated for last-minute AV or logistics emergencies.',
        `Run a pre-event readiness check with all ${volunteers.length} volunteers 24 hours before Day 1.`,
      ],
      estimatedImpact: 'Keeps festival execution resilient and on schedule',
      source: 'Rule Engine',
    });
  }

  // Deduplicate by fingerprint
  const seen = new Set();
  return recs.filter((r) => {
    if (seen.has(r.fingerprint)) return false;
    seen.add(r.fingerprint);
    return true;
  });
}

async function generateWithGemini({ settings, events, expenses, volunteers, resources, venues, alerts }) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const totalBudget = Number(settings.revisedBudget ?? settings.totalBudget) || 500000;
  const standaloneActual = expenses.filter((e) => !e.event).reduce((s, e) => s + (Number(e.actualAmount) || 0), 0);
  const scheduleSpending = events
    .filter((e) => e.status !== 'Cancelled')
    .reduce((s, e) => s + (Number(e.operatingCost) || Number(e.plannedBudget) || 0), 0);
  const totalActual = scheduleSpending > 0 ? scheduleSpending + standaloneActual : expenses.reduce((s, e) => s + (Number(e.actualAmount) || 0), 0);

  const summaryPayload = {
    festival: {
      name: settings.name,
      targetAttendees: settings.targetAttendees || 5000,
      initialBudget: settings.initialBudget || 500000,
      revisedBudget: totalBudget,
      totalActual,
      remainingBudget: totalBudget - totalActual,
      utilizationPct: Number(((totalActual / Math.max(1, totalBudget)) * 100).toFixed(1)),
    },
    venues: (venues || []).map((v) => ({
      code: v.code,
      name: v.name,
      capacity: v.capacity,
      status: v.status,
      hourlyOperatingCost: v.hourlyOperatingCost,
    })),
    activeAlerts: alerts.slice(0, 12).map((a) => ({
      severity: a.severity,
      type: a.type,
      title: a.title,
      message: a.message,
    })),
    volunteersSummary: {
      total: volunteers.length,
      available: volunteers.filter((v) => v.availability === 'Available').length,
      roles: [...new Set(volunteers.map((v) => v.role))],
    },
    resources: resources.map((r) => ({ code: r.code, name: r.name, totalQuantity: r.totalQuantity, condition: r.condition })),
    topEvents: events.slice(0, 16).map((e) => ({
      code: e.code,
      title: e.title,
      type: e.type,
      priority: e.priority,
      status: e.status,
      expectedAttendance: e.expectedAttendance,
      operatingCost: e.operatingCost || e.plannedBudget,
      date: e.date,
      time: `${e.startTime}-${e.endTime}`,
      venue: e.venue,
    })),
    pendingExpenses: expenses
      .filter((e) => !e.isCritical && e.paymentStatus === 'Pending')
      .slice(0, 8)
      .map((e) => ({ title: e.title, category: e.category, actualAmount: e.actualAmount })),
  };

  const prompt = `You are FestGuard AI, an expert college festival operations and crisis strategist.
Analyze this live festival snapshot and return a STRICT JSON array of 5 to 7 practical, specific, actionable recommendations to resolve the detected crises.
Each item must strictly follow this JSON object schema:
{
  "title": "Short imperative action title",
  "category": "Budget Redistribution" | "Expense Reduction" | "Volunteer Reallocation" | "Resource Optimization" | "Schedule Adjustment" | "General Strategy",
  "priority": "Critical" | "High" | "Medium",
  "description": "1-2 sentence explanation referencing actual event codes, ₹ figures, volunteer names, or resource names from the data.",
  "actionSteps": ["Step 1", "Step 2", "Step 3"],
  "estimatedImpact": "Concrete expected benefit (e.g., Frees ₹12,500 or Resolves double-booking)"
}
Return ONLY valid JSON array, no markdown fences, no commentary.

DATA:
${JSON.stringify(summaryPayload)}`;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.3,
          responseMimeType: 'application/json',
        },
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Gemini API HTTP ${response.status}`);
    }

    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) throw new Error('Empty response from Gemini API');

    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new Error('Gemini output was not a non-empty array');
    }

    const validCats = [
      'Budget Redistribution',
      'Expense Reduction',
      'Volunteer Reallocation',
      'Resource Optimization',
      'Schedule Adjustment',
      'General Strategy',
    ];
    const validPrio = ['Critical', 'High', 'Medium'];

    return parsed.map((item, idx) => ({
      fingerprint: `gemini:${Date.now()}:${idx}`,
      title: String(item.title || 'Optimize Festival Allocation').slice(0, 140),
      category: validCats.includes(item.category) ? item.category : 'General Strategy',
      priority: validPrio.includes(item.priority) ? item.priority : 'High',
      description: String(item.description || ''),
      actionSteps: Array.isArray(item.actionSteps) ? item.actionSteps.map(String).slice(0, 5) : [],
      estimatedImpact: String(item.estimatedImpact || 'Improves operational resilience'),
      source: 'Gemini AI',
    }));
  } finally {
    clearTimeout(timeout);
  }
}

export async function generateRecommendations(mode = 'auto') {
  const [settings, events, expenses, volunteers, resources, venues, alerts] = await Promise.all([
    getOrCreateSettings(),
    Event.find().lean(),
    Expense.find().lean(),
    Volunteer.find().lean(),
    Resource.find().lean(),
    Venue.find().lean(),
    Alert.find({ status: { $in: ['Active', 'Acknowledged'] } }).sort({ detectedAt: -1 }).lean(),
  ]);

  let items = [];
  let usedEngine = 'Rule Engine';
  let fallbackReason = null;

  if ((mode === 'gemini' || mode === 'auto') && isGeminiConfigured()) {
    try {
      items = await generateWithGemini({ settings, events, expenses, volunteers, resources, venues, alerts });
      usedEngine = 'Gemini AI';
    } catch (err) {
      fallbackReason = `Gemini API unavailable (${err.message}); automatically used built-in Rule Engine.`;
      items = buildRuleBasedRecommendations({ settings, events, expenses, volunteers, resources, venues, alerts });
      usedEngine = 'Rule Engine';
    }
  } else {
    if (mode === 'gemini' && !isGeminiConfigured()) {
      fallbackReason = 'GEMINI_API_KEY is not configured in backend/.env; used built-in Rule Engine instead.';
    }
    items = buildRuleBasedRecommendations({ settings, events, expenses, volunteers, resources, venues, alerts });
    usedEngine = 'Rule Engine';
  }

  // Persist recommendations: keep Accepted/Implemented items, replace stale "New" items from same source
  await Recommendation.deleteMany({ status: 'New' });
  const created = await Recommendation.insertMany(items);

  return {
    engine: usedEngine,
    geminiConfigured: isGeminiConfigured(),
    fallbackReason,
    generatedCount: created.length,
    recommendations: created,
  };
}
