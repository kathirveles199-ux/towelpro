// Business rules for tailor mode.
// Pure functions only: no React, no storage. The future backend must enforce
// the same rules; these exist so the screens behave correctly and can be tested.
// Rule IDs refer to "TOWEL PRO – Requirements & Workflow" (v1.0 draft).

export const HOUR_MS = 60 * 60 * 1000;

// Paise are used everywhere for money so no floating-point rounding errors creep in.
export function formatRupees(paise, lang = 'en') {
  const rupees = paise / 100;
  return new Intl.NumberFormat(lang === 'ta' ? 'ta-IN' : 'en-IN', {
    style: 'currency', currency: 'INR', minimumFractionDigits: 2,
  }).format(rupees);
}

export function formatRate(paise, lang = 'en') {
  if (paise < 100) return lang === 'ta' ? `${paise} பைசா` : `${paise} paise`;
  return formatRupees(paise, lang);
}

// Active time spent in an hour, excluding pauses (T-05, T-08, BR-15).
export function hourElapsed(hour, now) {
  if (!hour) return 0;
  const running = hour.status === 'running' && hour.resumedAt != null ? now - hour.resumedAt : 0;
  return Math.max(0, hour.activeMs + running);
}

// An hour is due for entry when its active time reaches the hour length (T-06).
export function isHourDue(hour, now, hourMs = HOUR_MS) {
  return hour?.status === 'running' && hourElapsed(hour, now) >= hourMs;
}

// The tailor may not move to the next hour until the current one is submitted (BR-04).
export function canStartNextHour(shift) {
  if (!shift || shift.endedAt) return false;
  const current = shift.hours[shift.hours.length - 1];
  return !current || current.status === 'submitted';
}

// Validate one production line before submitting an hour (T-11, T-12).
export function validateLine(line, items) {
  const errors = {};
  const item = items.find((i) => i.id === line.itemId);
  if (!item) errors.itemId = 'chooseItem';
  if (item && !item.colours.includes(line.colour)) errors.colour = 'chooseColour';
  const qty = Number(line.qty);
  if (line.qty === '' || line.qty == null) errors.qty = 'enterQty';
  else if (!Number.isInteger(qty) || qty < 0) errors.qty = 'wholeNumber';
  else if (qty > 2000) errors.qty = 'tooMany';
  return errors;
}

// Pieces already entered for an item by this tailor (all shifts in view).
export function enteredForItem(hours, itemId) {
  return hours.flatMap((h) => h.lines).filter((l) => l.itemId === itemId)
    .reduce((sum, l) => sum + Number(l.qty || 0), 0);
}

// Proposed BR-07: warn (not block) when entries would exceed the item's balance.
// `alreadyEnteredOnFloor` comes from the server in production; sample data here.
export function balanceWarning(item, alreadyEnteredOnFloor, newQty) {
  const remaining = item.quantity - alreadyEnteredOnFloor;
  return Number(newQty) > remaining ? { remaining } : null;
}

// Today's total (T-15): net = stitched − returned.
export function todaysTotals(hours) {
  const lines = hours.flatMap((h) => h.lines);
  const stitched = lines.reduce((s, l) => s + Number(l.qty || 0), 0);
  const approved = lines.reduce((s, l) => s + (l.approved ?? 0), 0);
  const returned = lines.reduce((s, l) => s + (l.returned ?? 0), 0);
  const awaiting = lines.filter((l) => l.approved == null).reduce((s, l) => s + Number(l.qty || 0), 0);
  return { stitched, approved, returned, net: stitched - returned, awaiting };
}

// Earnings (BR-01): approved pieces × that line's rate, captured when entered (BR-02).
export function earningsPaise(hours) {
  return hours.flatMap((h) => h.lines)
    .reduce((sum, l) => sum + (l.approved ?? 0) * l.ratePaise, 0);
}

// Hours for attendance (BR-15): total = sign-in to end; working = excluding pauses.
export function shiftHours(shift, now) {
  if (!shift) return { totalMs: 0, workingMs: 0 };
  const end = shift.endedAt ?? now;
  const totalMs = Math.max(0, end - shift.startedAt);
  const workingMs = shift.hours.reduce((s, h) => s + hourElapsed(h, end), 0);
  return { totalMs, workingMs };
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
