// Supervisor stage 2 rules: Machine Management (S-08 to S-10), Employee Development (S-11, S-12)
// and Production Handover (S-13 to S-15). Pure functions: no React, no storage.
// Rule IDs refer to "TOWEL PRO – Requirements & Workflow" (v1.2).
import { partsFor } from '../shared/parts.js';
import { ROSTER, pastSampleDay, tailorTotals, emptyOverlay, dayKey } from './floor.js';
import { atHour, HOUR_MS } from '../tailor/rules.js';
import { machineAt, todaysMoves } from '../shared/machines.js';
import { SAMPLE_JOB_ORDERS, SAMPLE_ACTIVE_BILLS, SAMPLE_PRICES, earlierEntered } from '../shared/adminData.js';
import { activeJobs, sampleBillsOnDay, lineBill } from '../shared/orders.js';

const DAY_MS = 24 * HOUR_MS;

// ---------- Sample data (invented, for demonstration only) ----------

// Prices and job orders now come from the shared admin data. These names stay for tests and defaults.
export { SAMPLE_PRICES };
export const JOB_ORDERS = withStatus(SAMPLE_JOB_ORDERS, SAMPLE_ACTIVE_BILLS);

// Mark each job order: active (being stitched; several at once), queued (waiting for "Make active"),
// or done stitching (was active before; dispatch may continue).
export function withStatus(jobs, activeBills) {
  const on = new Set(activeBills);
  return jobs.map((j) => ({ ...j, active: on.has(j.billNo) && !j.cancelledAt, queued: !on.has(j.billNo) && !j.activatedAt, cancelled: !!j.cancelledAt }));
}
// SAMPLE: the orders active on an earlier day (days ago ≥ 1), as job objects.
export function jobsOnDay(n, jobs = JOB_ORDERS) {
  return activeJobs(jobs, sampleBillsOnDay(n));
}

// Earlier repairs (before today), per machine. Today's repairs come from live alerts.
const PAST_REPAIRS = [
  { machine: 'M03', daysAgo: 1, from: [11, 10], mins: 55, costPaise: 45000, note: 'Belt replaced' },
  { machine: 'M15', daysAgo: 2, from: [15, 0], mins: 40, costPaise: 0, note: 'Timing adjusted' },
  { machine: 'M09', daysAgo: 4, from: [10, 30], mins: 90, costPaise: 120000, note: 'Motor brushes' },
  { machine: 'M04', daysAgo: 6, from: [12, 0], mins: 35, costPaise: 25000, note: 'Bobbin case' },
  { machine: 'M18', daysAgo: 12, from: [9, 40], mins: 120, costPaise: 210000, note: 'Hook replaced' },
  { machine: 'M07', daysAgo: 20, from: [14, 20], mins: 30, costPaise: 0, note: 'Thread tension' },
];

function rng(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; };
}

const machineNo = (m) => Number(m.replace('M', ''));
const defaultTailor = (m) => ROSTER.find((t) => t.machine === m);

// Thread, needle and oil changes the sample tailors logged on a given day (T-19).
function sampleLogs(machine, dayStart, until) {
  const r = rng(`${machine}-${dayKey(dayStart)}-consumables`);
  const logs = [];
  const add = (kind, amount, hour, min) => {
    const at = dayStart + hour * HOUR_MS + min * 60000;
    if (at <= until) logs.push({ id: `CL-${machine}-${dayKey(dayStart)}-${kind}-${hour}`, machine, kind, amount, at, by: defaultTailor(machine)?.id, source: 'tailor' });
  };
  if (r() < 0.45) add('thread', [0.25, 0.5][Math.floor(r() * 2)], 9 + Math.floor(r() * 8), Math.floor(r() * 60));
  if (r() < 0.35) add('needle', 1, 9 + Math.floor(r() * 8), Math.floor(r() * 60));
  if (r() < 0.3) add('oil', 1, 9 + Math.floor(r() * 8), Math.floor(r() * 60));
  return logs;
}

// ---------- Period helpers ----------

export const PERIODS = { today: 1, d7: 7, d15: 15, d30: 30 };
export function periodStart(now, period) { return atHour(now, 0) - (PERIODS[period] - 1) * DAY_MS; }
const daysAgo = (now, t) => Math.round((atHour(now, 0) - atHour(t, 0)) / DAY_MS);

// ---------- Consumables (S-09, BR-12, BR-13) ----------

// Rules for a quantity the supervisor enters or corrects.
export function validateAmount(kind, value) {
  if (value === '' || value == null) return 'enterAmount';
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 'positiveAmount';
  if (kind === 'thread') {
    if (n > 5) return 'tooMuchThread';
    if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) return 'twoDecimals';
  } else {
    if (!Number.isInteger(n)) return 'wholeNumber';
    if (n > 20) return 'tooMany';
  }
  return null;
}

// Every consumable log for one machine in the period: sample tailors' logs, the live tailor's logs,
// the supervisor's own entries, with the supervisor's corrections applied (each correction keeps who/when/was).
export function consumableLogs(machine, now, period, overlay = emptyOverlay(), floor = []) {
  const from = periodStart(now, period);
  const logs = [];
  for (let d = from; d <= now; d += DAY_MS) logs.push(...sampleLogs(machine, atHour(d, 0), now));
  // The live tailor's own logs (tailor mode), on whatever machine they were on at the time.
  for (const t of floor.filter((x) => x.live)) {
    for (const s of t.slots) for (const m of s.maint ?? []) {
      if (m.at >= from && machineAt(t.id, t.homeMachine ?? t.machine, todaysMoves(overlay.moves, now), m.at) === machine) {
        logs.push({ id: m.id, machine, kind: m.kind, amount: m.amount, at: m.at, by: t.id, source: 'tailor' });
      }
    }
  }
  for (const a of overlay.consumableAdds ?? []) if (a.machine === machine && a.at >= from && a.at <= now) logs.push({ ...a, source: 'supervisor' });
  return logs.map((l) => {
    const e = overlay.consumableEdits?.[l.id];
    return e ? { ...l, amount: e.amount, edited: { at: e.at, by: e.by, was: e.was } } : l;
  }).sort((a, b) => b.at - a.at);
}

export function addConsumable(overlay, machine, kind, amount, now, by) {
  if (validateAmount(kind, amount)) throw new Error('Invalid amount');
  const entry = { id: `CS-${machine}-${now}-${kind}`, machine, kind, amount: Number(amount), at: now, by };
  return { ...overlay, consumableAdds: [...(overlay.consumableAdds ?? []), entry] };
}

export function editConsumable(overlay, log, amount, now, by) {
  if (validateAmount(log.kind, amount)) throw new Error('Invalid amount');
  if (Number(amount) === log.amount) return overlay;
  const first = overlay.consumableEdits?.[log.id]?.was ?? log.amount; // keep the original tailor figure
  return { ...overlay, consumableEdits: { ...(overlay.consumableEdits ?? {}), [log.id]: { amount: Number(amount), at: now, by, was: first } } };
}

// prices: a price list, or a function giving the prices in force at a time (admin's price history).
export function materialPaise(logs, prices = SAMPLE_PRICES) {
  const at = typeof prices === 'function' ? prices : () => prices;
  return Math.round(logs.reduce((a, l) => a + l.amount * (at(l.at)[l.kind] ?? 0), 0));
}

// ---------- Repairs and service cost (BR-05, S-10) ----------

// Rupees typed by the supervisor → paise. Empty means no charge.
export function parseCost(value) {
  if (value === '' || value == null) return { paise: 0, error: null };
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return { paise: 0, error: 'costInvalid' };
  if (n > 100000) return { paise: 0, error: 'costTooHigh' };
  if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) return { paise: 0, error: 'twoDecimals' };
  return { paise: Math.round(n * 100), error: null };
}

// Repairs on one machine in the period: earlier ones (sample) and today's alerts, with downtime and cost.
export function repairsFor(machine, now, period, floor, overlay = emptyOverlay()) {
  const from = periodStart(now, period);
  const past = PAST_REPAIRS.filter((r) => r.machine === machine).map((r) => {
    const at = atHour(now, 0) - r.daysAgo * DAY_MS + (r.from[0] * 60 + r.from[1]) * 60000;
    return { id: `PR-${machine}-${r.daysAgo}`, at, fixedAt: at + r.mins * 60000, costPaise: r.costPaise, labourPaise: r.costPaise, note: r.note, status: 'closed' };
  });
  const today = floor.flatMap((t) => t.alerts).filter((a) => a.kind === 'repair' && a.machine === machine).map((a) => {
    const f = overlay.fixedAlerts?.[a.id];
    return { id: a.id, at: a.at, fixedAt: f?.at ?? null, costPaise: f?.costPaise ?? 0, labourPaise: f?.labourPaise ?? null, note: f?.note ?? '', status: f ? 'closed' : 'open' };
  });
  return [...past, ...today].filter((r) => r.at >= from && r.at <= now)
    .map((r) => ({ ...r, downtimeMs: (r.fixedAt ?? now) - r.at })).sort((a, b) => b.at - a.at);
}

// One line per machine for the Machine Management table (S-08). The supervisor sees material and
// service cost; the split into thread and needle cost is for the admin only.
export function machineTable(floor, now, period, overlay = emptyOverlay(), prices = SAMPLE_PRICES) {
  return [...floor].sort((a, b) => machineNo(a.machine) - machineNo(b.machine)).map((t) => {
    const logs = consumableLogs(t.machine, now, period, overlay, floor);
    const repairs = repairsFor(t.machine, now, period, floor, overlay);
    // Service = labour + every part fitted (at repair or as maintenance). A repair's cost already holds the
    // parts fitted during it, so its labour is kept apart (or worked out) and parts are counted once.
    const parts = partsFor(t.machine, now, period, overlay);
    const partsPaise = parts.reduce((a, p) => a + p.costPaise, 0);
    const repairParts = (id) => parts.filter((p) => p.alertId === id).reduce((a, p) => a + p.costPaise, 0);
    const labourPaise = repairs.reduce((a, r) => a + (r.labourPaise ?? Math.max(0, r.costPaise - repairParts(r.id))), 0);
    return {
      machine: t.machine, status: t.status, tailorId: t.id, tailorName: t.name,
      logs, repairs,
      materialPaise: materialPaise(logs, prices),
      // Admin only (A-06): the split by consumable.
      costByKind: Object.fromEntries(['thread', 'needle', 'oil'].map((k) => [k, materialPaise(logs.filter((l) => l.kind === k), prices)])),
      parts, partsPaise, labourPaise,
      servicePaise: labourPaise + partsPaise,
      downtimeMs: repairs.reduce((a, r) => a + r.downtimeMs, 0),
      qty: ['thread', 'needle', 'oil'].reduce((o, k) => ({ ...o, [k]: logs.filter((l) => l.kind === k).reduce((a, l) => a + l.amount, 0) }), {}),
    };
  });
}

// ---------- Employee Development (S-11, S-12) ----------

const workingMs = (t) => t.slots.filter((s) => s.closedAt).reduce((a, s) => a + (s.closedAt - s.startsAt), 0);

// Each tailor's production and approval history for the filters, most approved pieces first.
// Today comes from the live floor; earlier days are full sample days.
export function teamHistory(floor, now, { period = 'd7', billNo = '', company = '' } = {}, jobs = JOB_ORDERS) {
  const days = PERIODS[period] ?? 7;
  const jobOf = (b) => jobs.find((j) => j.billNo === b);
  // Orders run in parallel, so the filters apply to each entry line, not to the whole day.
  const okLine = (l) => { const b = lineBill(l, jobs); return (!billNo || b === billNo) && (!company || jobOf(b)?.company === company); };
  const rows = floor.map((t) => {
    const perDay = [];
    for (let n = 0; n < days; n++) {
      const whole = n === 0 ? t : pastSampleDay(ROSTER.find((r) => r.id === t.id) ?? t, atHour(now, 0) - n * DAY_MS, jobsOnDay(n, jobs));
      if (!whole.present) continue;
      const day = { ...whole, slots: whole.slots.map((sl) => ({ ...sl, lines: sl.lines.filter(okLine) })) };
      const tot = tailorTotals(day);
      if ((billNo || company) && !tot.submitted) continue;
      const bills = [...new Set(day.slots.flatMap((sl) => sl.lines).map((l) => lineBill(l, jobs)))];
      perDay.push({ daysAgo: n, date: atHour(now, 0) - n * DAY_MS, bills, ...tot, workingMs: workingMs(whole) });
    }
    const sum = (k) => perDay.reduce((a, d) => a + d[k], 0);
    const submitted = sum('submitted'); const approved = sum('approved'); const returned = sum('returned');
    const hours = sum('workingMs') / HOUR_MS;
    return {
      tailorId: t.id, name: t.name, machine: t.machine, live: t.live, perDay,
      days: perDay.length, submitted, approved, returned, pending: sum('pending'),
      returnPct: submitted ? (returned / submitted) * 100 : 0,
      perHour: hours ? approved / hours : 0,
    };
  });
  return rows.sort((a, b) => b.approved - a.approved || a.returnPct - b.returnPct || a.name.localeCompare(b.name));
}

// A tailor's own earlier days for "My work" (tailor mode): the `days` days before today, newest first.
// Same sample days as the supervisor's Team tab, so both show the same figures. Earnings = approved pieces
// × the rate saved on each entry (BR-01, BR-02). A day not worked is listed with present: false.
export function tailorDays(tailorId, now, days = 7, jobs = JOB_ORDERS) {
  const who = ROSTER.find((r) => r.id === tailorId);
  const out = [];
  for (let n = 1; n <= days; n++) {
    const date = atHour(now, 0) - n * DAY_MS;
    const day = who ? pastSampleDay(who, date, jobsOnDay(n, jobs)) : null;
    if (!day?.present) { out.push({ daysAgo: n, date, present: false }); continue; }
    const lines = day.slots.flatMap((sl) => sl.lines);
    out.push({
      daysAgo: n, date, present: true, bills: [...new Set(lines.map((l) => lineBill(l, jobs)))], ...tailorTotals(day), workingMs: workingMs(day),
      earningsPaise: lines.reduce((a, l) => a + (l.approved ?? 0) * l.ratePaise, 0),
    });
  }
  return out;
}

// The last completed calendar month for a tailor (client's request 19 Dec 2026): on 19 Dec, November.
// Earnings = approved pieces × the rate saved on each entry; days worked, approved and returned.
export function lastMonthSummary(tailorId, now) {
  const d = new Date(now);
  const from = new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime();
  const to = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  const n = Math.round((atHour(now, 0) - from) / DAY_MS); // days back to the 1st of last month
  const days = tailorDays(tailorId, now, n).filter((x) => x.date >= from && x.date < to && x.present);
  const sum = (k) => days.reduce((a, x) => a + x[k], 0);
  return {
    monthStart: from, daysWorked: days.length,
    submitted: sum('submitted'), approved: sum('approved'), returned: sum('returned'), earningsPaise: sum('earningsPaise'),
  };
}

export const companies = (jobs = JOB_ORDERS) => [...new Set(jobs.map((j) => j.company))];

// ---------- Production Handover (S-13 to S-15, BR-10, BR-11) ----------

// SAMPLE: what was approved, made ready and dispatched before today.
const EARLIER = {
  2481: { approved: { i1: 5080, i2: 1765, i3: 3330 }, ready: { i1: 4200, i2: 1500, i3: 3000 },
    dispatches: [{ id: 'DS-2481-1', daysAgo: 2, items: { i1: 2000, i2: 800, i3: 1500 }, receivedBy: 'Ravi (Sample Textiles)' }] },
  2490: { approved: { q1: 4180, q2: 3400 }, ready: { q1: 2000, q2: 1500 }, dispatches: [] },
  2476: { approved: { p1: 8000, p2: 6000 }, ready: { p1: 8000, p2: 6000 },
    dispatches: [
      { id: 'DS-2476-1', daysAgo: 9, items: { p1: 4000, p2: 3000 }, receivedBy: 'Kumar (Sample Home Linen)' },
      { id: 'DS-2476-2', daysAgo: 6, items: { p1: 4000, p2: 3000 }, receivedBy: 'Kumar (Sample Home Linen)' },
    ] },
};

export const emptyHandover = () => ({ ready: [], dispatches: [] });

// The flow for one job order, item by item: arrival → stitching → to complete → ready → dispatched.
export function handoverFlow(job, floor, now, handover = emptyHandover()) {
  const early = EARLIER[job.billNo] ?? { approved: {}, ready: {}, dispatches: [] };
  // Today's entry lines for this order's items (item ids are unique per order; lines also carry the bill).
  // Counted for any order that is or was active (its stitching may have finished today).
  const today = (itemId, key) => (!job.queued ? floor.reduce((a, t) => a + t.slots.flatMap((s) => s.lines)
    .filter((l) => l.itemId === itemId && (!l.billNo || l.billNo === job.billNo)).reduce((x, l) => x + (key === 'qty' ? Number(l.qty) : l[key] ?? 0), 0), 0) : 0);
  const mine = (list) => list.filter((r) => r.billNo === job.billNo && r.at <= now);
  const dispatches = [
    ...early.dispatches.map((d) => ({ ...d, billNo: job.billNo, at: atHour(now, 0) - d.daysAgo * DAY_MS + 16 * HOUR_MS, sample: true })),
    ...mine(handover.dispatches),
  ].sort((a, b) => b.at - a.at);
  const readyRecords = mine(handover.ready);
  const counts = (handover.counts ?? {})[job.billNo] ?? {};
  const damages = mine(handover.damages ?? []);
  const items = job.items.map((it) => {
    const stitched = job.active ? (earlierEntered(job)[it.id] ?? 0) + today(it.id, 'qty')
      : job.queued ? 0 : (early.approved[it.id] ?? earlierEntered(job)[it.id] ?? 0) + today(it.id, 'qty');
    const approved = (early.approved[it.id] ?? 0) + today(it.id, 'approved');
    const ready = (early.ready[it.id] ?? 0) + readyRecords.reduce((a, r) => a + (r.items[it.id] ?? 0), 0);
    const dispatched = dispatches.reduce((a, d) => a + (d.items[it.id] ?? 0), 0);
    // Arrival count (shortage) and damaged pieces (owner's notes): the order is worked against what
    // actually arrived, and damaged pieces are not good pieces.
    const count = counts[it.id] ?? null;
    const received = count ? count.counted : it.quantity;
    const damaged = damages.filter((d) => d.itemId === it.id).reduce((a, d) => a + d.pieces, 0);
    const good = Math.max(0, approved - damaged);
    return {
      ...it, stitched, approved, received, shortage: count ? it.quantity - count.counted : null, count, damaged, good,
      toComplete: Math.max(0, received - good),
      ready, dispatched,
      canMarkReady: Math.max(0, good - ready), // BR-10: only approved, finished and packed pieces
      canDispatch: Math.max(0, ready - dispatched),
      canDamage: Math.max(0, good - ready),
    };
  });
  const total = (k) => items.reduce((a, i) => a + i[k], 0);
  const keys = ['quantity', 'received', 'stitched', 'approved', 'damaged', 'good', 'toComplete', 'ready', 'dispatched'];
  const totals = Object.fromEntries(keys.map((k) => [k, total(k)]));
  return { job, items, totals, dispatches, readyRecords, damages, complete: totals.dispatched >= totals.received }; // BR-11
}

function checkQty(entries, items, limitKey) {
  const errors = {};
  let any = false;
  for (const it of items) {
    const v = entries[it.id];
    if (v === '' || v == null || Number(v) === 0) continue;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0) errors[it.id] = 'wholeNumber';
    else if (n > it[limitKey]) errors[it.id] = limitKey === 'canMarkReady' ? 'moreThanApproved' : 'moreThanReady';
    else any = true;
  }
  if (!any && !Object.keys(errors).length) errors._ = 'enterSomePieces';
  return errors;
}

// S-14: the supervisor records pieces as ready to dispatch after finishing and packing, per item.
export function validateReady(entries, flow) { return checkQty(entries, flow.items, 'canMarkReady'); }

// S-15: a dispatch (partial allowed) with the date and who received it.
export function validateDispatch({ date, receivedBy, items }, flow, now) {
  const errors = checkQty(items, flow.items, 'canDispatch');
  if (!receivedBy || !receivedBy.trim()) errors.receivedBy = 'enterReceivedBy';
  if (!date) errors.date = 'enterDate';
  else if (new Date(`${date}T00:00`).getTime() > atHour(now, 0)) errors.date = 'futureDate';
  return errors;
}

const clean = (items) => Object.fromEntries(Object.entries(items).filter(([, v]) => Number(v) > 0).map(([k, v]) => [k, Number(v)]));

export function recordReady(handover, flow, entries, now, by) {
  if (Object.keys(validateReady(entries, flow)).length) throw new Error('Invalid ready entry');
  const rec = { id: `RD-${flow.job.billNo}-${now}`, billNo: flow.job.billNo, at: now, by, items: clean(entries) };
  return { ...handover, ready: [...handover.ready, rec] };
}

export function recordDispatch(handover, flow, form, now, by) {
  if (Object.keys(validateDispatch(form, flow, now)).length) throw new Error('Invalid dispatch');
  const rec = { id: `DS-${flow.job.billNo}-${now}`, billNo: flow.job.billNo, at: now, date: form.date, by, receivedBy: form.receivedBy.trim(), items: clean(form.items) };
  return { ...handover, dispatches: [...handover.dispatches, rec] };
}

// ---------- Arrival count and damaged pieces (owner's notes: shortage, counting mistakes, damage) ----------
export function validateCount(entries, flow, checkedBy) {
  const e = {};
  let any = false;
  for (const it of flow.items) {
    const v = entries[it.id];
    if (v === '' || v == null) continue;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0) e[it.id] = 'wholeNumber';
    else if (n > it.quantity * 2) e[it.id] = 'tooHigh';
    else any = true;
  }
  if (!checkedBy || !checkedBy.trim()) e.checkedBy = 'enterCheckedBy';
  if (!any && !Object.keys(e).filter((k) => k !== 'checkedBy').length) e._ = 'enterSomePieces';
  return e;
}
// A recount replaces the earlier count for that item; the earlier one is kept in `was`.
export function recordCount(handover, flow, entries, checkedBy, now, by) {
  if (Object.keys(validateCount(entries, flow, checkedBy)).length) throw new Error('Invalid count');
  const bill = flow.job.billNo;
  const cur = { ...((handover.counts ?? {})[bill] ?? {}) };
  for (const [id, v] of Object.entries(entries)) {
    if (v === '' || v == null) continue;
    cur[id] = { counted: Number(v), checkedBy: checkedBy.trim(), at: now, by, ...(cur[id] ? { was: { counted: cur[id].counted, at: cur[id].at, by: cur[id].by } } : {}) };
  }
  return { ...handover, counts: { ...(handover.counts ?? {}), [bill]: cur } };
}

export const DAMAGE_REASONS = ['cloth', 'stitching', 'cutting', 'other'];
export function validateDamage(f, flow) {
  const e = {};
  const it = flow.items.find((x) => x.id === f.itemId);
  if (!it) e.itemId = 'required';
  const n = Number(f.pieces);
  if (f.pieces === '' || f.pieces == null) e.pieces = 'required';
  else if (!Number.isInteger(n) || n < 1) e.pieces = 'wholeNumber';
  else if (it && n > it.canDamage) e.pieces = 'moreThanGood';
  if (!DAMAGE_REASONS.includes(f.reason)) e.reason = 'required';
  if (!f.checkedBy || !f.checkedBy.trim()) e.checkedBy = 'enterCheckedBy';
  if ((f.note ?? '').length > 120) e.note = 'tooLong';
  return e;
}
export function recordDamage(handover, flow, f, now, by) {
  if (Object.keys(validateDamage(f, flow)).length) throw new Error('Invalid damage');
  const rec = { id: `DM-${flow.job.billNo}-${now}`, billNo: flow.job.billNo, itemId: f.itemId, pieces: Number(f.pieces), reason: f.reason,
    checkedBy: f.checkedBy.trim(), tailorId: f.tailorId || null, note: (f.note ?? '').trim(), at: now, by };
  return { ...handover, damages: [...(handover.damages ?? []), rec] };
}

export { daysAgo };
