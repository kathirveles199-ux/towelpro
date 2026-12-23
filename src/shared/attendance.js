// Attendance & Hours (A-11 to A-13, S-16, S-17, BR-14, BR-15).
// - Tailors: in time = Start in tailor mode; out time = End shift, or the end of the shift if they forget (marked "auto").
// - Supervisors: in time = Start on their clock screen, out time = End shift (21 Dec 2026). If they never
//   press End, the out time becomes the end of the shift once overtime can no longer run (marked "auto").
// - Helpers: marked present by the supervisor or the owner (daily wage, attendance only: 21 Dec 2026).
// - Nobody corrects their own attendance: a supervisor's record is corrected by the owner (21 Dec 2026).
// - Any sign-in or mark counts as a present day (client's choice, 18 Dec 2026).
// - Working hours exclude pauses and repair time; total hours run from in to out.
// - Every correction keeps who changed it, when, and what it was before (BR-13).
import { atHour, HOUR_MS, shiftHours } from '../tailor/rules.js';
import { people, shiftOnDay, shiftAt } from './settings.js';
import { pastSampleDay } from '../supervisor/floor.js';
import { machineTimeline, todaysMoves } from './machines.js';
import { USES_SERVER } from './api.js';
import { serverDays } from './serverDays.js';
import { registerMismatch } from './register.js';

const DAY_MS = 24 * HOUR_MS;
const pad = (n) => String(n).padStart(2, '0');
export const dateKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const toHHMM = (t) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export function atHHMM(dayStart, hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return atHour(dayStart, 0) + (h * 60 + m) * 60000;
}
function mergedOverlap(windows, from, to) {
  const ws = windows.map((w) => ({ from: Math.max(from, w.from), to: Math.min(to, w.to) })).filter((w) => w.to > w.from).sort((a, b) => a.from - b.from);
  let total = 0; let curF = null; let curT = null;
  for (const w of ws) {
    if (curT == null || w.from > curT) { if (curT != null) total += curT - curF; curF = w.from; curT = w.to; } else curT = Math.max(curT, w.to);
  }
  return total + (curT != null ? curT - curF : 0);
}

// SAMPLE: a 30–45 minute lunch pause around 1 PM for invented tailors, and one forgotten sign-out a day.
function hash(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
// The meal break comes 4 hours into the shift (1 pm for the 9 am day shift).
const sampleLunch = (id, day, shiftStart) => { const from = shiftStart + 4 * HOUR_MS + (hash(`${id}-${day}-l`) % 10) * 60000; return { from, to: from + (30 + (hash(`${id}-${day}-d`) % 16)) * 60000 }; };
const sampleForgot = (id, day, ids) => ids.length > 0 && ids[hash(`${dateKey(day)}-forgot`) % ids.length] === id;
// SAMPLE: helpers and supervisors were marked on earlier days; roughly one day in nine absent.
const sampleMarked = (p, day) => hash(`${p.id}-${dateKey(day)}`) % 9 !== 0;

// SAMPLE: on earlier days the supervisor's marks match the app, except for one tailor every few days.
function sampleMark(p, row, day, now, everyone) {
  if (!p.sample || day >= atHour(now, 0) || row.unmarked) return null;
  const tailors = everyone.filter((x) => x.role === 'tailor' && x.sample);
  const h = hash(`${dateKey(day)}-register`);
  const odd = h % 9 === 0 && tailors[(h >>> 4) % tailors.length]?.id === p.id;
  return { present: odd ? !row.present : row.present, at: day + 9.5 * HOUR_MS, by: p.id === 'S01' ? 'A01' : 'S01', sample: true, history: [] };
}

// One person's day. `floorEntry` = the tailor as the floor shows them that day (from buildFloor / pastSampleDay).
// A shift belongs to the date it started (a night shift ends the next morning).
function tailorDay(p, day, now, floorEntry, tailorState, moves) {
  const occ = shiftOnDay(day, p.shiftId ?? 'D');
  const endOfShift = occ.end;
  if (!floorEntry?.present || !floorEntry.startedAt) return { present: false };
  const inAt = floorEntry.startedAt;
  // Live tailor on this device: real start, pauses and sign-out.
  if (floorEntry.live && tailorState?.shift) {
    const s = tailorState.shift;
    // Still not signed out an hour after the shift (and no overtime): out time = end of shift (BR-14).
    const forgot = !s.endedAt && now >= endOfShift + HOUR_MS && !s.afterHours;
    const out = s.endedAt ?? (forgot ? endOfShift : null);
    const { totalMs, workingMs } = shiftHours(s, out ?? now);
    return { present: true, in: inAt, out, outAuto: forgot, totalMs, workingMs };
  }
  // Sample tailor.
  const finished = now >= endOfShift;
  const out = finished ? endOfShift : null;
  const until = out ?? now;
  const lunch = sampleLunch(p.id, day, occ.start);
  const repairs = (floorEntry.alerts ?? []).filter((a) => a.kind === 'repair').map((a) => ({ from: a.at, to: a.closedAt ?? until }));
  // Lunch and repair time can overlap: count each minute once.
  const lost = mergedOverlap([lunch, ...repairs], inAt, until);
  const totalMs = Math.max(0, until - inAt);
  return { present: true, in: inAt, out, outAuto: false, totalMs, workingMs: Math.max(0, totalMs - lost), sampleForgotCandidate: finished };
}

// Everyone's attendance for one day. `floor` = that day's floor; `corrections` = the shared record's attendance.
export function attendanceDay(dayStart, { now, floor = [], tailorState = null, corrections = {}, moves = [], store, staffShifts = {}, register = {} } = {}) {
  const day = atHour(dayStart, 0);
  const key = dateKey(day);
  const isFuture = day > atHour(now, 0);
  const fixes = corrections[key] ?? {};
  const everyone = people(store).filter((p) => p.active || fixes[p.id]);
  const forgotIds = floor.filter((t) => t.present && !t.live).map((t) => t.id).sort();
  const dayMoves = todaysMoves(moves, day + 12 * HOUR_MS);

  return everyone.map((p) => {
    let row;
    if (isFuture) row = { present: false };
    else if (p.role === 'tailor' && USES_SERVER) {
      // Only what was recorded: no sample lunches, forgotten sign-outs or earlier days.
      row = serverDays[key]?.[p.id] ? { ...serverDays[key][p.id] } : { present: false, unmarked: true };
      const t = floor.find((x) => x.id === p.id);
      if (row.present && t) row.machines = [...new Set(machineTimeline(p.id, t.homeMachine ?? t.machine, dayMoves, day, Math.min(now, day + DAY_MS)).map((s) => s.machine))];
    }
    else if (p.role === 'tailor') {
      let t = floor.find((x) => x.id === p.id);
      // At 2 am today's floor still shows last night's shift: that belongs to yesterday, and tonight's has not started.
      const running = shiftAt(now, p.shiftId ?? 'D');
      if (t && !t.live && dateKey(running.day) !== key) t = day < running.day ? pastSampleDay(t, day) : null;
      if (t?.live && tailorState?.shift?.date && tailorState.shift.date !== key) t = null;
      row = tailorDay(p, day, now, t, tailorState, moves);
      // SAMPLE: one tailor a day forgot to sign out; the out time became the end of the shift (BR-14).
      if (row.present && row.sampleForgotCandidate && sampleForgot(p.id, day, forgotIds)) row = { ...row, outAuto: true };
      if (t) row.machines = [...new Set(machineTimeline(p.id, t.homeMachine ?? t.machine, dayMoves, day, Math.min(now, day + DAY_MS)).map((s) => s.machine))];
    } else if (p.role === 'supervisor' && staffShifts[key]?.[p.id]) {
      // The supervisor's own Start / End shift.
      const own = staffShifts[key][p.id];
      const occ = shiftOnDay(day, p.shiftId ?? 'D');
      const auto = !own.out && now >= occ.otEnd;
      const out = own.out ?? (auto ? occ.end : null);
      const until = out ?? now;
      const totalMs = Math.max(0, until - own.in);
      row = { present: true, in: own.in, out, outAuto: auto, totalMs, workingMs: totalMs, source: 'app' };
    } else if (p.sample && dateKey(day) !== dateKey(now) && sampleMarked(p, day)) {
      const occ = shiftOnDay(day, p.shiftId ?? 'D');
      const inAt = occ.start; const out = occ.end;
      row = { present: true, in: inAt, out, totalMs: out - inAt, workingMs: out - inAt, source: 'marked', markedBy: 'S01' };
    } else row = { present: false, unmarked: !isFuture };

    // The supervisor's manual mark (src/shared/register.js). For helpers it is their attendance.
    const mark = register[key]?.[p.id] ?? sampleMark(p, row, day, now, everyone);
    if (p.role === 'helper' && mark && !mark.sample) row = { present: mark.present, unmarked: false, in: null, out: null, totalMs: 0, workingMs: 0, source: 'marked', markedBy: mark.by };

    // A correction by the supervisor or owner replaces what was recorded.
    const fix = fixes[p.id];
    if (fix) {
      const present = fix.present;
      const occ = shiftOnDay(day, p.shiftId ?? 'D');
      const inAt = present && fix.in ? atHHMM(day, fix.in) : null;
      // An out time earlier than the in time is the next morning (night shift).
      const outAt = present && fix.out ? atHHMM(day, fix.out) + (fix.in && fix.out < fix.in ? DAY_MS : 0) : null;
      const out = outAt ?? (present ? row.out ?? null : null);
      const end = out ?? (now < occ.end ? now : occ.end);
      const totalMs = present && inAt ? Math.max(0, end - inAt) : 0;
      // Pauses recorded by the app still count against working hours.
      const pausedMs = row.present ? Math.max(0, (row.totalMs ?? 0) - (row.workingMs ?? 0)) : 0;
      row = { ...row, present, in: inAt, out, outAuto: false, totalMs, workingMs: Math.max(0, totalMs - (p.role === 'tailor' ? pausedMs : 0)), unmarked: false, corrected: fix };
    }
    // Overtime: time after the shift's end (not when the out time was set automatically).
    const endOfShift = shiftOnDay(day, p.shiftId ?? 'D').end;
    const end = row.out ?? (now < shiftOnDay(day, p.shiftId ?? 'D').otEnd ? now : null);
    const overtimeMs = row.present && row.in && !row.outAuto && end ? Math.max(0, end - endOfShift) : 0;
    const full = { id: p.id, name: p.name, role: p.role, active: p.active, machines: [], register: mark ?? null, ...row };
    return { ...full, mismatch: registerMismatch(full), overtimeMs, source: row.source ?? (p.role === 'tailor' ? 'app' : 'marked') };
  });
}

// ---------- Corrections ----------
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
// `overnight`: the person's shift crosses midnight, so an out time before the in time is the next morning.
export function validateCorrection(f, overnight = false) {
  const e = {};
  if (!f.present) return e;
  if (!f.in) e.in = 'required';
  else if (!HHMM.test(f.in)) e.in = 'timeFormat';
  if (f.out) {
    if (!HHMM.test(f.out)) e.out = 'timeFormat';
    else if (!e.in && f.out === f.in) e.out = 'outBeforeIn';
    else if (!e.in && f.out < f.in && !overnight) e.out = 'outBeforeIn';
  }
  if (f.note && f.note.length > 120) e.note = 'tooLong';
  return e;
}

// Saves a correction for one person on one day, keeping the earlier version (BR-13).
export function setAttendance(att = {}, key, id, form, row, now, by) {
  if (Object.keys(validateCorrection(form, true)).length) throw new Error('Invalid attendance');
  // Nobody corrects their own attendance (21 Dec 2026): the owner corrects a supervisor's.
  if (by === id) throw new Error('Own attendance');
  const before = (att[key] ?? {})[id];
  const was = before
    ? { present: before.present, in: before.in, out: before.out, by: before.by, at: before.at }
    : { present: !!row?.present, in: row?.in ? toHHMM(row.in) : null, out: row?.out ? toHHMM(row.out) : null, auto: !!row?.outAuto };
  const entry = {
    present: !!form.present, in: form.present ? form.in : null, out: form.present ? (form.out || null) : null,
    note: (form.note ?? '').trim(), by, at: now, history: [...(before?.history ?? []), was],
  };
  return { ...att, [key]: { ...(att[key] ?? {}), [id]: entry } };
}

// Present days for a person between two day starts (inclusive), for the employee card.
export function presentDays(id, fromDay, toDay, rowsFor) {
  let n = 0;
  for (let d = atHour(fromDay, 0); d <= toDay; d += DAY_MS) if (rowsFor(d).find((r) => r.id === id)?.present) n += 1;
  return n;
}
