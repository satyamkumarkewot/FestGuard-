export function toMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== 'string') return 0;
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function eventDurationHours(event) {
  const diff = toMinutes(event.endTime) - toMinutes(event.startTime);
  return diff > 0 ? Math.round((diff / 60) * 100) / 100 : 1;
}

export function eventsOverlap(a, b) {
  if (!a || !b) return false;
  if (a.date !== b.date) return false;
  const startA = toMinutes(a.startTime);
  const endA = toMinutes(a.endTime);
  const startB = toMinutes(b.startTime);
  const endB = toMinutes(b.endTime);
  return startA < endB && startB < endA;
}

export function formatINR(amount) {
  const num = Number(amount) || 0;
  return '₹' + Math.round(num).toLocaleString('en-IN');
}

export function normalizeVenue(venue) {
  return (venue || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Given a list of active/planned events allocating a specific resource,
 * returns the peak concurrent quantity required and the overlapping event cluster.
 */
export function computePeakConcurrentResourceUsage(allocationsByEvent) {
  const byDate = new Map();
  for (const item of allocationsByEvent) {
    if (!byDate.has(item.event.date)) byDate.set(item.event.date, []);
    byDate.get(item.event.date).push(item);
  }

  let globalPeak = 0;
  let peakDate = null;
  let peakWindow = null;
  let peakEvents = [];

  for (const [date, items] of byDate.entries()) {
    // Build sweep-line events: at identical timestamps, process releases (-qty) before acquisitions (+qty)
    const points = [];
    for (const item of items) {
      const start = toMinutes(item.event.startTime);
      const end = toMinutes(item.event.endTime);
      points.push({ time: start, delta: item.quantity, type: 'start', item });
      points.push({ time: end, delta: -item.quantity, type: 'end', item });
    }
    points.sort((x, y) => {
      if (x.time !== y.time) return x.time - y.time;
      return x.type === 'end' ? -1 : 1;
    });

    let currentQty = 0;
    const active = new Map();
    for (const pt of points) {
      currentQty += pt.delta;
      if (pt.type === 'start') {
        active.set(String(pt.item.event._id), pt.item);
      } else {
        active.delete(String(pt.item.event._id));
      }
      if (currentQty > globalPeak) {
        globalPeak = currentQty;
        peakDate = date;
        peakWindow = `${String(Math.floor(pt.time / 60)).padStart(2, '0')}:${String(pt.time % 60).padStart(2, '0')}`;
        peakEvents = Array.from(active.values()).map((a) => ({
          id: String(a.event._id),
          code: a.event.code,
          title: a.event.title,
          startTime: a.event.startTime,
          endTime: a.event.endTime,
          quantity: a.quantity,
        }));
      }
    }
  }

  return {
    peakQuantity: globalPeak,
    peakDate,
    peakWindow,
    peakEvents,
  };
}
