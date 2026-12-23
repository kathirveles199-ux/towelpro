// Periods for every date filter: today, the last N days, or a custom range (client's request, 22 Dec 2026).
// A period is a key ('today', 'd7', 'd15', 'd30') or { from: 'YYYY-MM-DD', to: 'YYYY-MM-DD' } (both days included).
import { USES_SERVER } from './api.js';

const DAY_MS = 24 * 3600000;
const pad = (n) => String(n).padStart(2, '0');
export const dayISO = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const fromISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
const midnight = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const addDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };
export const daysBetween = (a, b) => Math.round((midnight(b) - midnight(a)) / DAY_MS);

export const PERIOD_DAYS = { today: 1, d7: 7, d15: 15, d30: 30, d90: 90 };
export const MAX_RANGE_DAYS = 92; // longest custom range: about three months
export const isCustom = (p) => !!p && typeof p === 'object';

export function validateRange(p, now) {
  if (!p.from || !p.to) return 'rangeRequired';
  if (p.to < p.from) return 'rangeOrder';
  if (p.to > dayISO(now)) return 'futureDate';
  if (daysBetween(fromISO(p.from), fromISO(p.to)) + 1 > MAX_RANGE_DAYS) return 'rangeLong';
  return null;
}

// { from, to } in ms (to = the end of the last day, never after now), the day starts, newest first, and
// how many days ago the range begins and ends.
export function periodRange(now, period) {
  const today = midnight(now);
  const custom = isCustom(period) && !validateRange(period, now);
  const from = custom ? fromISO(period.from) : addDays(today, -((PERIOD_DAYS[period] ?? 7) - 1));
  const last = custom ? fromISO(period.to) : today;
  const days = [];
  for (let d = last; d >= from; d = addDays(d, -1)) days.push(d);
    // Factory build: entries carry the factory PC's clock, which may be a little ahead of this screen's.
  const end = addDays(last, 1) - 1;
  return { from, last, to: USES_SERVER ? end : Math.min(now, end), days, startAgo: daysBetween(from, today), endAgo: daysBetween(last, today) };
}

export function periodText(tr, lang, period) {
  if (!isCustom(period)) return tr(`p_${period}`);
  const f = (s) => new Date(fromISO(s)).toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', { day: 'numeric', month: 'short' });
  return period.from === period.to ? f(period.from) : `${f(period.from)} – ${f(period.to)}`;
}
