// Supervisor-mode data and rules. Pure functions: no React, no storage.
// The floor is built from (1) invented sample tailors, generated the same way every time
// for a given day and time, and (2) the live tailor-mode demo on this device, if any.
// "overlay" holds the supervisor's own decisions: { approvals, fixedAlerts, moves, assignments, ... }.
// Several job orders can be active at once (20 Dec 2026): `jobs` = the active orders; each tailor works on
// the order the supervisor assigned (src/shared/orders.js) and every entry line carries its bill number.
// A repair alert belongs to the MACHINE: if the supervisor moves the tailor to another machine,
// the alert stays with the broken machine and whoever is now on it waits for the repair.
// Rule IDs refer to "TOWEL PRO – Requirements & Workflow" (v1.1).
import { SAMPLE_JOB_ORDERS } from '../shared/adminData.js';
import { billAt } from '../shared/orders.js';
import { USES_SERVER } from '../shared/api.js';
import { serverWork } from '../shared/serverDays.js';
import { dayISO } from '../shared/period.js';

const JOB = SAMPLE_JOB_ORDERS[0]; // default when no job orders are passed (tests)
import { HOUR_MS, atHour, nextClockHour, slotLabel, itemRates } from '../tailor/rules.js';
import { SAMPLE_PEOPLE, roster, scheduleOn, shiftAt, shiftOnDay, currentShift } from '../shared/settings.js';
import { machineAt, machineTimeline, todaysMoves } from '../shared/machines.js';

// SAMPLE ROSTER ONLY: invented names (src/shared/settings.js). T07 and T12 match the tailor-mode demo accounts.
// ROSTER = the default sample tailors; roster() = who is on the floor now, after the owner's settings.
export const ROSTER = SAMPLE_PEOPLE.filter((p) => p.role === 'tailor').map(({ id, name, machine }) => ({ id, name, machine }));
export { roster };

// Two sample breakdowns so the alert flow can be shown (minutes after midnight).
const SAMPLE_REPAIRS = { T04: 10 * 60 + 20, T15: 11 * 60 + 40 };
const SAMPLE_NEEDLE = { T09: 14 * 60 + 5 };

export const emptyOverlay = () => ({ approvals: {}, fixedAlerts: {}, moves: [], consumableAdds: [], consumableEdits: {}, attendance: {}, partChanges: [], stockIns: [], assignments: [], staffShifts: {}, register: {}, stockOuts: [] });

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
const rngFor = (s) => mulberry32(hash(s));
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];

export function dayKey(t) {
  const d = new Date(t);
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

function overlap(a1, a2, b1, b2) { return Math.max(0, Math.min(a2, b2) - Math.max(a1, b1)); }

// Sample breakdowns raised by invented tailors, with the machine they were on at the time.
function sampleAlerts(t, now, overlay) {
  const day = dayKey(now);
  const midnight = atHour(now, 0);
  const moves = overlay.moves ?? [];
  const alerts = [];
  for (const [kind, table] of [['repair', SAMPLE_REPAIRS], ['needle', SAMPLE_NEEDLE]]) {
    if (table[t.id] == null) continue;
    const at = midnight + table[t.id] * 60000;
    if (now < at) continue;
    const id = `AL-${t.id}-${day}-${kind}`;
    const fixed = overlay.fixedAlerts[id];
    alerts.push({ id, kind, at, status: fixed ? 'closed' : 'open', closedAt: fixed?.at ?? null, tailorId: t.id, machine: machineAt(t.id, t.machine, moves, at) });
  }
  return alerts;
}

// SAMPLE: an earlier day is over, so its sample breakdowns were fixed. Without this a past day
// would count the rest of the day as lost to an open repair. Typical times: repair 40 min, needle 10.
const PAST_FIX_MIN = { repair: 40, needle: 10 };
export function pastDayOverlay(dayStart) {
  const day = dayKey(dayStart + 12 * HOUR_MS);
  const fixedAlerts = {};
  for (const [kind, table] of [['repair', SAMPLE_REPAIRS], ['needle', SAMPLE_NEEDLE]]) {
    for (const [id, min] of Object.entries(table)) {
      fixedAlerts[`AL-${id}-${day}-${kind}`] = { at: dayStart + (min + PAST_FIX_MIN[kind]) * 60000, by: 'sample', costPaise: 0, note: '' };
    }
  }
  return { ...emptyOverlay(), fixedAlerts };
}
// One sample tailor's whole earlier day.
// An earlier day = the shift that STARTED on that date (a night shift ends the next morning), seen after it ended.
// Factory build: an earlier day is what the server recorded for it.
export const serverDay = (dayStart) => serverWork.floorDays[dayISO(dayStart)] ?? [];
export const pastNow = (t, dayStart) => shiftOnDay(atHour(dayStart, 0), t.shiftId ?? 'D').end + HOUR_MS;
export const pastSampleDay = (t, dayStart, jobs = [JOB]) => sampleTailor(t, pastNow(t, dayStart), pastDayOverlay(atHour(dayStart, 0)), null, jobs);
const asList = (jobs) => (Array.isArray(jobs) ? jobs : [jobs]);

// Repair windows of every machine: { machine, from, to }.
function repairWindows(alerts, now) {
  return alerts.filter((a) => a.kind === 'repair').map((a) => ({ machine: a.machine, from: a.at, to: a.closedAt ?? now }));
}

// The times a tailor could not stitch because the machine they were on was under repair.
function blockedFor(t, now, overlay, windows) {
  const segs = machineTimeline(t.id, t.machine, overlay.moves ?? [], atHour(now, 0), now);
  const out = [];
  for (const sg of segs) {
    for (const w of windows) {
      if (w.machine !== sg.machine) continue;
      const from = Math.max(sg.from, w.from); const to = Math.min(sg.to, w.to);
      if (to > from) out.push({ from, to });
    }
  }
  return out;
}

// One invented tailor's day up to `now`. Same day + same time → same result.
// `blocked` = time windows lost to a machine under repair (worked out by buildFloor).
export function sampleTailor(t, now, overlay = emptyOverlay(), blocked = null, jobs = [JOB]) {
  const active = asList(jobs);
  // The tailor's shift occurrence at `now` (a night shift runs into the next morning and keeps its start date).
  const occ = shiftAt(now, t.shiftId ?? 'D');
  const day = dayKey(occ.day);
  const r = rngFor(`${t.id}-${day}`);
  const startedAt = occ.start + Math.floor(r() * 20 - 8) * 60000; // 8 minutes early to 11 late
  const base = { ...t, live: false, startedAt, slots: [], alerts: [], pause: null };
  // Someone the owner added has no sample work: they appear once they sign in on tailor mode.
  if (now < startedAt || t.sample === false) return { ...base, startedAt: null, present: false, status: 'notStarted' };

  const alerts = sampleAlerts(t, now, overlay);
  const lostTo = blocked ?? blockedFor(t, now, overlay, repairWindows(alerts, now));

  const dayEnd = occ.end;
  const slots = [];
  let s = startedAt;
  let e = s < occ.start ? occ.start + HOUR_MS : nextClockHour(s);
  while (s < Math.min(now, dayEnd)) {
    const id = `${t.id}-${day}-${new Date(e).getHours()}`;
    const rs = rngFor(id);
    const closed = now >= e;
    const lines = [];
    // The order this tailor was on during the slot (a reassignment applies from the next slot).
    const bill = billAt(t, s, overlay.assignments ?? [], active);
    const job = active.find((j) => j.billNo === bill);
    if (closed && job) {
      const lost = lostTo.reduce((a, w) => a + overlap(s, e, w.from, w.to), 0);
      let total = Math.round((36 + rs() * 22) * (e - s - lost) / HOUR_MS);
      const n = rs() < 0.3 && total > 10 ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const qty = k === n - 1 ? total : Math.round(total * (0.4 + rs() * 0.2));
        total -= qty;
        const item = pick(rs, job.items);
        const rate = pick(rs, itemRates(job, item));
        const lineId = `${id}-${k}`;
        const ret = Math.floor(rs() * 3); // sample returns for work approved earlier in the day
        let approved = null; let returned = null; let approvedBy = null;
        if (overlay.approvals[lineId]) ({ approved, returned, by: approvedBy = null } = overlay.approvals[lineId]);
        else if (e <= now - 2 * HOUR_MS) { returned = Math.min(ret, qty); approved = qty - returned; approvedBy = 'S01'; /* SAMPLE */ }
        lines.push({ id: lineId, billNo: job.billNo, itemId: item.id, stitch: rate.stitch, colour: pick(rs, item.colours), qty, ratePaise: rate.ratePaise, approved, returned, approvedBy });
      }
    }
    slots.push({ id, startsAt: s, endsAt: e, closedAt: closed ? e : null, status: closed ? 'submitted' : 'running', overtime: false, lines });
    s = e; e = s + HOUR_MS;
  }

  const openRepair = alerts.some((a) => a.kind === 'repair' && a.status === 'open');
  let status = 'working';
  if (openRepair) status = 'repair';
  else if (now >= dayEnd) status = 'ended';
  else if (rngFor(`${t.id}-${day}-${new Date(now).getHours()}-break`)() < 0.1 && new Date(now).getMinutes() >= 20 && new Date(now).getMinutes() < 35) status = 'break';
  return { ...base, present: true, status, slots, alerts };
}

// The tailor using tailor mode on this device, as the supervisor sees them.
export function liveTailor(t, tailorState, overlay = emptyOverlay()) {
  const { shift, alerts = [] } = tailorState;
  const mapLine = (l) => { const a = l.approved == null && overlay.approvals[l.id]; return a ? { ...l, approved: a.approved, returned: a.returned, approvedBy: a.by } : l; };
  const slots = (shift?.slots ?? []).map((s) => ({ ...s, lines: s.lines.map(mapLine) }));
  const myAlerts = alerts.map((a) => ({
    ...a, tailorId: t.id, machine: machineAt(t.id, t.machine, overlay.moves ?? [], a.at),
    status: overlay.fixedAlerts[a.id] ? 'closed' : a.status,
  }));
  let status = 'notStarted';
  if (shift?.endedAt) status = 'ended';
  else if (shift) {
    const openRepair = myAlerts.some((a) => a.kind === 'repair' && a.status === 'open');
    if (openRepair) status = 'repair';
    else if (shift.pause) status = 'break';
    else if (slots.some((s) => s.status === 'due')) status = 'due';
    else if (shift.afterHours) status = 'ended';
    else status = 'working';
  }
  return { ...t, live: true, present: !!shift, startedAt: shift?.startedAt ?? null, status, slots, alerts: myAlerts, pause: shift?.pause ?? null };
}

// `dayStart` (earlier days): each tailor is shown after the shift that started on that date ended.
export function buildFloor(now, overlay = emptyOverlay(), tailorState = null, jobs = [JOB], dayStart = null) {
  const liveId = tailorState?.tailorId && tailorState.shift !== undefined ? tailorState.tailorId : null;
  const moves = todaysMoves(overlay.moves, now);
  const ov = { ...overlay, moves };
  // All repair windows on the floor, so time lost is charged to whoever was on the broken machine.
  const team = roster();
  const windows = repairWindows(team.filter((t) => t.id !== liveId).flatMap((t) => sampleAlerts(t, now, ov)), now);
  const floor = team.map((t) => (t.id === liveId
    ? liveTailor(t, tailorState, ov)
    : dayStart != null ? sampleTailor(t, Math.min(pastNow(t, dayStart), now), ov, null, jobs)
      : sampleTailor(t, now, ov, blockedFor(t, now, ov, windows), jobs)));
  const broken = new Set(floor.flatMap((t) => t.alerts).filter((a) => a.kind === 'repair' && a.status === 'open').map((a) => a.machine));
  return floor.map((t) => {
    const machine = machineAt(t.id, t.machine, moves, now);
    let { status } = t;
    if (t.present && !['ended', 'notStarted'].includes(status)) {
      if (broken.has(machine)) status = 'repair';
      else if (status === 'repair') status = 'working'; // moved off the broken machine
    }
    // The order the tailor is on now (assigned or default), shown on the floor.
    const billNo = billAt(t, now, overlay.assignments ?? [], asList(jobs));
    return { ...t, homeMachine: t.machine, machine, status, billNo };
  });
}

// BR-05a: during a repair the supervisor moves the tailor to another machine.
// The two tailors swap machines. A machine that is itself under repair cannot be chosen.
export function changeMachine(overlay, floor, tailorId, toMachine, now, by) {
  const a = floor.find((t) => t.id === tailorId);
  const b = floor.find((t) => t.machine === toMachine);
  if (!a || !b || a.id === b.id) throw new Error('Pick another machine');
  const broken = new Set(openAlerts(floor).filter((x) => x.kind === 'repair').map((x) => x.machine));
  if (broken.has(toMachine)) throw new Error(`${toMachine} is under repair`);
  const move = { id: `MV-${a.id}-${now}`, at: now, by, a: { tailorId: a.id, from: a.machine, to: b.machine }, b: { tailorId: b.id, from: b.machine, to: a.machine } };
  return { ...overlay, moves: [...(overlay.moves ?? []), move] };
}

// Today's machine changes involving one tailor, newest first.
export function movesFor(overlay, tailorId, now) {
  return todaysMoves(overlay.moves, now).filter((m) => (m.a.tailorId === tailorId || m.b.tailorId === tailorId))
    .map((m) => (m.a.tailorId === tailorId ? { ...m.a, at: m.at, other: m.b.tailorId } : { ...m.b, at: m.at, other: m.a.tailorId }))
    .reverse();
}

const linesOf = (tailor) => tailor.slots.flatMap((s) => s.lines);

// slotFilter: null (whole shift), an hour of the day (standard hours), or { at } = the clock hour starting at
// `at` (standard or overtime, any time of day or night).
export function tailorTotals(tailor, slotFilter = null) {
  const slots = slotFilter == null ? tailor.slots
    : typeof slotFilter === 'object' ? tailor.slots.filter((s) => s.endsAt > slotFilter.at && s.endsAt <= slotFilter.at + HOUR_MS)
      : tailor.slots.filter((s) => (new Date(s.endsAt).getHours() + 23) % 24 === slotFilter && !s.overtime);
  const lines = slots.flatMap((s) => s.lines);
  const sum = (f) => lines.reduce((acc, l) => acc + (f(l) ?? 0), 0);
  return {
    submitted: sum((l) => l.qty),
    approved: sum((l) => l.approved),
    returned: sum((l) => l.returned),
    pending: sum((l) => (l.approved == null ? l.qty : 0)),
  };
}

// Dashboard cards (S-01).
export function floorStats(floor) {
  const totals = floor.reduce((acc, t) => {
    const x = tailorTotals(t);
    Object.keys(x).forEach((k) => { acc[k] += x[k]; });
    return acc;
  }, { submitted: 0, approved: 0, returned: 0, pending: 0 });
  const underRepair = floor.filter((t) => t.status === 'repair').length;
  return {
    ...totals,
    present: floor.filter((t) => t.present).length,
    working: floor.filter((t) => t.status === 'working' || t.status === 'due').length,
    onBreak: floor.filter((t) => t.status === 'break').length,
    machinesTotal: floor.length,
    machinesRunning: floor.length - underRepair,
    underRepair,
    staff: floor.length,
  };
}

// Pieces submitted per standard clock hour of one shift (S-03): the shift running at `now` unless given.
// Only that shift's tailors count; a night shift's hours run 9 pm … 5 am.
export function piecesByHour(floor, now = Date.now(), shiftId = currentShift(now).id) {
  const occ = shiftAt(now, shiftId);
  const mine = floor.filter((t) => (t.shiftId ?? 'D') === shiftId);
  const hours = [];
  for (let at = occ.start; at < occ.end; at += HOUR_MS) {
    const qty = mine.reduce((acc, t) => acc + t.slots
      .filter((s) => !s.overtime && s.endsAt > at && s.endsAt <= at + HOUR_MS)
      .flatMap((s) => s.lines).reduce((a, l) => a + l.qty, 0), 0);
    hours.push({ hour: new Date(at).getHours(), at, qty });
  }
  // Overtime after the shift (any time until the next morning): the hours someone worked, marked ot.
  const ot = new Map();
  for (const t of mine) for (const s of t.slots) {
    if (!s.overtime || s.endsAt <= occ.end) continue;
    const at = occ.end + Math.floor((s.endsAt - 1 - occ.end) / HOUR_MS) * HOUR_MS;
    ot.set(at, (ot.get(at) ?? 0) + s.lines.reduce((a, l) => a + l.qty, 0));
  }
  for (const [at, qty] of [...ot].sort((a, b) => a[0] - b[0])) hours.push({ hour: new Date(at).getHours(), at, qty, ot: true });
  return hours;
}

export function openAlerts(floor) {
  const onMachine = (m) => floor.find((t) => t.machine === m);
  return floor.flatMap((t) => t.alerts.filter((a) => a.status === 'open').map((a) => {
    const now = onMachine(a.machine) ?? t;
    return { ...a, raisedBy: t.id, raisedByName: t.name, tailorId: now.id, tailorName: now.name, moved: now.id !== t.id };
  }))
    .sort((a, b) => (a.kind === b.kind ? a.at - b.at : a.kind === 'repair' ? -1 : 1));
}

// Lines waiting for the supervisor's count, oldest first (S-06).
export function pendingLines(tailor) {
  return tailor.slots.flatMap((s) => s.lines.filter((l) => l.approved == null).map((l) => ({ ...l, slotLabel: slotLabel(s), slotId: s.id })));
}

// BR-08 / BR-09: the supervisor counts and records returns per line.
export function validateReturn(returned, qty) {
  if (returned === '' || returned == null) return 'enterReturned';
  const n = Number(returned);
  if (!Number.isInteger(n) || n < 0) return 'wholeNumber';
  if (n > qty) return 'moreThanStitched';
  return null;
}

export function approveBatch(overlay, entries, now, by) {
  const approvals = { ...overlay.approvals };
  for (const e of entries) {
    if (validateReturn(e.returned, e.qty)) throw new Error(`Invalid return for ${e.lineId}`);
    const returned = Number(e.returned);
    approvals[e.lineId] = { approved: e.qty - returned, returned, at: now, by };
  }
  return { ...overlay, approvals };
}

// BR-05: only the supervisor marks a repair done. For a repair the supervisor may add the
// service cost (mechanic charge, parts) in paise and a short note (S-08).
// costPaise = the whole repair (labour + parts fitted); labourPaise kept separately for the parts/labour split.
export function fixAlert(overlay, alertId, now, by, { costPaise = 0, labourPaise = null, note = '' } = {}) {
  return { ...overlay, fixedAlerts: { ...overlay.fixedAlerts, [alertId]: { at: now, by, costPaise, labourPaise, note: note.trim() } } };
}

// One active order's progress: earlier days (sample) + today's pieces on the floor for this order,
// and how many tailors are on it now.
export function jobProgress(floor, earlierPieces, job = JOB) {
  const ordered = job.items.reduce((a, i) => a + i.quantity, 0);
  const mine = (l) => (l.billNo ? l.billNo === job.billNo : job.items.some((i) => i.id === l.itemId));
  const today = floor.reduce((a, t) => a + t.slots.flatMap((sl) => sl.lines).filter(mine).reduce((x, l) => x + Number(l.qty || 0), 0), 0);
  const done = earlierPieces + today;
  const tailors = floor.filter((t) => t.billNo === job.billNo && t.present && t.status !== 'ended').length;
  return { ordered, done, today, balance: Math.max(0, ordered - done), tailors };
}

export { JOB };

// The floor for any day: today's live floor, or an earlier day rebuilt from sample data (read-only).
// `jobsOn(daysAgo)` = the orders active on that day.
export function floorForDay(dayStart, now, todayFloor, jobsOn = () => [JOB]) {
  if (atHour(dayStart, 0) === atHour(now, 0)) return todayFloor;
  if (USES_SERVER) return serverDay(dayStart);
  const n = Math.round((atHour(now, 0) - atHour(dayStart, 0)) / (24 * HOUR_MS));
  return buildFloor(now, pastDayOverlay(atHour(dayStart, 0)), null, jobsOn(n), atHour(dayStart, 0));
}
