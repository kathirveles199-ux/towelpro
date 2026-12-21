// Supervisors start and end their own shift (client's decision, 21 Dec 2026).
// After signing in, a supervisor sees a clock screen with a Start button. Start = their in time,
// End shift = their out time, as tailors do. Helpers do not sign in: the supervisor or the owner marks them.
// Kept in the shared floor record as staffShifts[date][id] = { in, out, restarts }.
// The date is the shift's start date (a shift belongs to the date it started).
import { dateKey } from './attendance.js';
import { shiftAt } from './settings.js';

export const staffShiftKey = (now, shiftId = 'D', s) => dateKey(shiftAt(now, shiftId, s).day);
export const staffShiftOf = (rec, key, id) => rec?.[key]?.[id] ?? null;

// Start, or start again after ending (the first in time stays; the out time is cleared).
export function startStaffShift(rec = {}, key, id, now) {
  const day = rec[key] ?? {};
  const cur = day[id];
  if (cur && !cur.out) return rec;
  const next = cur ? { ...cur, out: null, restarts: [...(cur.restarts ?? []), now] } : { in: now, out: null };
  return { ...rec, [key]: { ...day, [id]: next } };
}

export function endStaffShift(rec = {}, key, id, now) {
  const cur = rec[key]?.[id];
  if (!cur || cur.out) throw new Error('No running shift');
  return { ...rec, [key]: { ...rec[key], [id]: { ...cur, out: now } } };
}
