// Business rules for tailor mode.
// Pure functions only: no React, no storage. The future backend must enforce
// the same rules; these exist so the screens behave correctly and can be tested.
// Rule IDs refer to "TOWEL PRO – Requirements & Workflow" (v1.1).
// All times are milliseconds on the factory's local clock.

import { DEFAULT_SHIFT, scheduleOn, occurrenceOf } from '../shared/settings.js';

export const HOUR_MS = 60 * 60 * 1000;

// Standard working day. Will come from Settings & Masters (Admin tab 10).
// Default shift; the owner's shift timings (Settings) are read through scheduleOn(t).
export const SCHEDULE = DEFAULT_SHIFT;
export { scheduleOn };

export const STITCHES = ['1/4', '1/2', '3/4'];

export function atHour(t, h) {
  const d = new Date(t);
  d.setHours(h, 0, 0, 0);
  return d.getTime();
}

export function nextClockHour(t) {
  const d = new Date(t);
  d.setMinutes(0, 0, 0);
  return d.getTime() + HOUR_MS;
}

// The shift occurrence for time t with fixed timings (a night shift ends the next morning).
export const occurrenceFor = (t, schedule) => occurrenceOf(t, () => schedule);

// T-05: the slot a tailor enters when pressing Start at time t.
// Slots follow the clock (9–10, 10–11 … 5–6; a night shift 9–10 pm … 5–6 am). A late start gets a short
// first slot (9:40 → 9:40–10:00). An early start (up to 2 hours) joins the first hour. After the last
// standard hour there is no slot: only overtime (T-20).
export function firstSlotWindow(t, schedule = scheduleOn(t)) {
  const occ = occurrenceFor(t, schedule);
  if (t >= occ.end) return null;
  if (t < occ.start) return { startsAt: t, endsAt: occ.start + HOUR_MS };
  return { startsAt: t, endsAt: nextClockHour(t) };
}

// The standard slot that follows one ending at `endsAt`, or null after the last hour.
export function nextStandardWindow(endsAt, schedule = scheduleOn(endsAt)) {
  if (endsAt >= occurrenceFor(endsAt - 1, schedule).end) return null;
  return { startsAt: endsAt, endsAt: endsAt + HOUR_MS };
}

// T-20: an overtime slot runs from now to the next clock hour.
export function overtimeWindow(t) {
  return { startsAt: t, endsAt: nextClockHour(t) };
}

// Time paused inside [from, to). An open pause has no `until`.
export function pausedWithin(pauses, from, to) {
  return pauses.reduce((sum, p) => {
    const a = Math.max(from, p.since);
    const b = Math.min(to, p.until ?? to);
    return sum + Math.max(0, b - a);
  }, 0);
}

// Working time in a slot (BR-15): clock time in the slot minus pauses.
export function slotWorkedMs(slot, pauses, now) {
  const end = Math.min(now, slot.closedAt ?? slot.endsAt);
  if (end <= slot.startsAt) return 0;
  return end - slot.startsAt - pausedWithin(pauses, slot.startsAt, end);
}

export function allPauses(shift) {
  return shift.pause ? [...shift.pauses, { since: shift.pause.since }] : shift.pauses;
}

// BR-04: every finished slot must be entered. The next slot still starts on the clock,
// but the app keeps asking until these are filled in.
export function dueSlots(shift) {
  return shift ? shift.slots.filter((s) => s.status === 'due') : [];
}

// While the admin has entries unlocked (client, 23 Dec 2026), a tailor may correct an hour already saved:
// today's only, and never once the supervisor has approved any of it.
export function canCorrect(slot, shift, now, unlocked) {
  const d = new Date(now);
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return !!unlocked && slot?.status === 'submitted' && shift?.date === today && slot.lines.every((l) => l.approved == null);
}

export function runningSlot(shift) {
  return shift?.slots.find((s) => s.status === 'running') ?? null;
}

// Tailor rates: each item of a job order has its own rate for each stitch size (owner's change, 22 Dec 2026).
// Orders saved before that have one set of rates for the whole order (stitchRates): used when an item has none.
export function itemRates(job, item) {
  if (item?.rates) return STITCHES.filter((s) => item.rates[s] != null).map((s) => ({ stitch: s, ratePaise: item.rates[s] }));
  return job?.stitchRates ?? [];
}
export function rateFor(job, stitch, itemId) {
  const item = job.items.find((i) => i.id === itemId);
  return itemRates(job, item).find((r) => r.stitch === stitch)?.ratePaise;
}

// Validate one production line before saving a slot (T-11, T-12).
// The stitch size must have a rate on the chosen item.
export function validateLine(line, job) {
  const errors = {};
  const item = job.items.find((i) => i.id === line.itemId);
  if (!item) errors.itemId = 'chooseItem';
  if (rateFor(job, line.stitch, line.itemId) == null) errors.stitch = 'chooseStitch';
  if (item && !item.colours.includes(line.colour)) errors.colour = 'chooseColour';
  const qty = Number(line.qty);
  if (line.qty === '' || line.qty == null) errors.qty = 'enterQty';
  else if (!Number.isInteger(qty) || qty < 0) errors.qty = 'wholeNumber';
  else if (qty > 2000) errors.qty = 'tooMany';
  return errors;
}

// Pieces already entered for an item by this tailor today.
export function enteredForItem(slots, itemId) {
  return slots.flatMap((s) => s.lines).filter((l) => l.itemId === itemId)
    .reduce((sum, l) => sum + Number(l.qty || 0), 0);
}

// Proposed BR-07: warn (not block) when entries would exceed the item's balance.
export function balanceWarning(item, alreadyEnteredOnFloor, newQty) {
  const remaining = item.quantity - alreadyEnteredOnFloor;
  return Number(newQty) > remaining ? { remaining } : null;
}

// Today's total (T-15): net = stitched − returned.
export function todaysTotals(slots) {
  const lines = slots.flatMap((s) => s.lines);
  const stitched = lines.reduce((s, l) => s + Number(l.qty || 0), 0);
  const approved = lines.reduce((s, l) => s + (l.approved ?? 0), 0);
  const returned = lines.reduce((s, l) => s + (l.returned ?? 0), 0);
  const awaiting = lines.filter((l) => l.approved == null).reduce((s, l) => s + Number(l.qty || 0), 0);
  return { stitched, approved, returned, net: stitched - returned, awaiting };
}

// Earnings (BR-01): approved pieces × the rate captured when the line was saved (BR-02).
export function earningsPaise(slots) {
  return slots.flatMap((s) => s.lines)
    .reduce((sum, l) => sum + (l.approved ?? 0) * l.ratePaise, 0);
}

// Hours for attendance (BR-15): total = Start to end; working = slots minus pauses.
export function shiftHours(shift, now) {
  if (!shift) return { totalMs: 0, workingMs: 0 };
  const end = shift.endedAt ?? now;
  const pauses = allPauses(shift);
  const totalMs = Math.max(0, end - shift.startedAt);
  const workingMs = shift.slots.reduce((s, slot) => s + slotWorkedMs(slot, pauses, end), 0);
  return { totalMs, workingMs };
}

// ---- Formatting ----

export function formatRupees(paise, lang = 'en') {
  return new Intl.NumberFormat(lang === 'ta' ? 'ta-IN' : 'en-IN', {
    style: 'currency', currency: 'INR', minimumFractionDigits: 2,
  }).format(paise / 100);
}

export function formatRate(paise, lang = 'en') {
  if (paise < 100) return lang === 'ta' ? `${paise} பைசா` : `${paise} paise`;
  return formatRupees(paise, lang);
}

export function stitchLabel(stitch, lang = 'en') {
  const glyph = { '1/4': '¼', '1/2': '½', '3/4': '¾' }[stitch] ?? stitch;
  return lang === 'ta' ? `${glyph} அங்குலம்` : `${glyph} inch`;
}

export function formatTime(t) {
  return new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
}

// Hour labels with am/pm on every label (client's request, 20 Dec 2026): "9–10 am", "11 am–12 pm",
// "12–1 pm", "5–6 pm". h = hour of day, 0–23.
const h12 = (h) => ((h + 11) % 12) + 1;
const ap = (h) => ((h % 24) < 12 ? 'am' : 'pm');
export const hourShort = (h) => `${h12(h)} ${ap(h)}`;
// The same range on two lines for narrow boxes and the chart, marked with the hour's own am/pm:
// ['9–10', 'am'], ['11–12', 'am'] (11 am to noon), ['11–12', 'pm'] (11 pm to midnight).
export function rangeLines(h) {
  return [`${h12(h)}–${h12(h + 1)}`, ap(h)];
}
export function hourRange(h) {
  return ap(h) === ap(h + 1) ? `${h12(h)}–${h12(h + 1)} ${ap(h)}` : `${hourShort(h)}–${hourShort(h + 1)}`;
}

// A tailor's thread, oil and needle logs for the shift (today), summed per kind.
// `unit`: needle thread is counted in kg or metres (Settings); only entries in that unit are added up.
export function maintToday(shift, unit = 'kg') {
  const out = { thread: { times: 0, amount: 0 }, bobbin: { times: 0, amount: 0 }, oil: { times: 0, amount: 0 }, needle: { times: 0, amount: 0 } };
  for (const sl of shift?.slots ?? []) for (const m of sl.maint ?? []) {
    if (!out[m.kind] || (m.kind === 'thread' && (m.unit ?? 'kg') !== unit)) continue;
    out[m.kind].times += 1;
    if (m.kind !== 'oil' || m.unit === 'ml') out[m.kind].amount += Number(m.amount) || 0; // oil: ml only
  }
  for (const k of ['thread', 'bobbin']) out[k].amount = Math.round(out[k].amount * 100) / 100;
  return out;
}

export function slotLabel(slot) {
  return `${formatTime(slot.startsAt)} – ${formatTime(slot.closedAt ?? slot.endsAt)}`;
}

export function formatClock(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function formatDuration(ms, lang = 'en') {
  const mins = Math.round(ms / 60000);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return lang === 'ta' ? `${h} ம ${m} நி` : `${h}h ${m}m`;
}

// How one clock hour looks on the timeline (T-07). Pure, so it can be tested.
// done = entered · current = running · paused = running but on a break or repair ·
// missed = finished but pieces not entered yet (the app keeps asking, BR-04) ·
// upcoming = later today · none = a past hour with no work (before Start, or after End shift).
export function hourState(slot, shift, now) {
  if (!slot) return null;
  if (slot.status === 'submitted') return 'done';
  if (slot.status === 'due') return 'missed';
  if (slot.status === 'running') return shift.pause ? 'paused' : 'current';
  return 'upcoming';
}

// Did a machine repair stop work during this hour? (T-09)
export function repairHit(slot, shift, now) {
  if (!slot) return false;
  const repairs = [...shift.pauses, ...(shift.pause ? [shift.pause] : [])].filter((p) => p.reason === 'repair');
  const end = slot.closedAt ?? Math.min(slot.endsAt, now);
  return pausedWithin(repairs, slot.startsAt, end) > 0;
}
