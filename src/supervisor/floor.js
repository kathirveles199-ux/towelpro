// Supervisor-mode data and rules. Pure functions: no React, no storage.
// The floor is built from (1) invented sample tailors, generated the same way every time
// for a given day and time, and (2) the live tailor-mode demo on this device, if any.
// "overlay" holds the supervisor's own decisions: { approvals, fixedAlerts }.
// Rule IDs refer to "TOWEL PRO – Requirements & Workflow" (v1.1).
import { ACTIVE_JOB_ORDER as JOB } from '../tailor/sampleData.js';
import { SCHEDULE, HOUR_MS, atHour, nextClockHour, slotLabel } from '../tailor/rules.js';

// SAMPLE ROSTER ONLY: invented names. T07 and T12 match the tailor-mode demo accounts.
const NAMES = ['Lakshmi', 'Selvi', 'Kavitha', 'Ramesh', 'Saranya', 'Muthu', 'Geetha', 'Vijaya', 'Anitha', 'Prakash',
  'Revathi', 'Murugan', 'Jaya', 'Senthil', 'Malar', 'Bharathi', 'Kumar', 'Deepa', 'Sathya', 'Mani'];
export const ROSTER = NAMES.map((name, i) => {
  const n = String(i + 1).padStart(2, '0');
  return { id: `T${n}`, name, machine: `M${n}` };
});

// Two sample breakdowns so the alert flow can be shown (minutes after midnight).
const SAMPLE_REPAIRS = { T04: 10 * 60 + 20, T15: 11 * 60 + 40 };
const SAMPLE_NEEDLE = { T09: 14 * 60 + 5 };

export const emptyOverlay = () => ({ approvals: {}, fixedAlerts: {} });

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

// One invented tailor's day up to `now`. Same day + same time → same result.
export function sampleTailor(t, now, overlay = emptyOverlay()) {
  const day = dayKey(now);
  const r = rngFor(`${t.id}-${day}`);
  const startedAt = atHour(now, SCHEDULE.startHour) + Math.floor(r() * 20 - 8) * 60000; // 8:52 – 9:11
  const base = { ...t, live: false, startedAt, slots: [], alerts: [], pause: null };
  if (now < startedAt) return { ...base, present: false, status: 'notStarted' };

  const midnight = atHour(now, 0);
  const alerts = [];
  let repairFrom = null; let repairTo = null;
  if (SAMPLE_REPAIRS[t.id] != null && now >= midnight + SAMPLE_REPAIRS[t.id] * 60000) {
    const id = `AL-${t.id}-${day}-repair`;
    const at = midnight + SAMPLE_REPAIRS[t.id] * 60000;
    const fixed = overlay.fixedAlerts[id];
    alerts.push({ id, kind: 'repair', at, status: fixed ? 'closed' : 'open', closedAt: fixed?.at ?? null, tailorId: t.id, machine: t.machine });
    repairFrom = at; repairTo = fixed?.at ?? now;
  }
  if (SAMPLE_NEEDLE[t.id] != null && now >= midnight + SAMPLE_NEEDLE[t.id] * 60000) {
    const id = `AL-${t.id}-${day}-needle`;
    const fixed = overlay.fixedAlerts[id];
    alerts.push({ id, kind: 'needle', at: midnight + SAMPLE_NEEDLE[t.id] * 60000, status: fixed ? 'closed' : 'open', closedAt: fixed?.at ?? null, tailorId: t.id, machine: t.machine });
  }

  const dayEnd = atHour(now, SCHEDULE.endHour);
  const slots = [];
  let s = startedAt;
  let e = s < atHour(now, SCHEDULE.startHour) ? atHour(now, SCHEDULE.startHour) + HOUR_MS : nextClockHour(s);
  while (s < Math.min(now, dayEnd)) {
    const id = `${t.id}-${day}-${new Date(e).getHours()}`;
    const rs = rngFor(id);
    const closed = now >= e;
    const lines = [];
    if (closed) {
      const lost = repairFrom != null ? overlap(s, e, repairFrom, repairTo) : 0;
      let total = Math.round((36 + rs() * 22) * (e - s - lost) / HOUR_MS);
      const n = rs() < 0.3 && total > 10 ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const qty = k === n - 1 ? total : Math.round(total * (0.4 + rs() * 0.2));
        total -= qty;
        const item = pick(rs, JOB.items);
        const rate = pick(rs, JOB.stitchRates);
        const lineId = `${id}-${k}`;
        const ret = Math.floor(rs() * 3); // sample returns for work approved earlier in the day
        let approved = null; let returned = null;
        if (overlay.approvals[lineId]) ({ approved, returned } = overlay.approvals[lineId]);
        else if (e <= now - 2 * HOUR_MS) { returned = Math.min(ret, qty); approved = qty - returned; }
        lines.push({ id: lineId, itemId: item.id, stitch: rate.stitch, colour: pick(rs, item.colours), qty, ratePaise: rate.ratePaise, approved, returned });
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
  const mapLine = (l) => (l.approved == null && overlay.approvals[l.id] ? { ...l, ...overlay.approvals[l.id] } : l);
  const slots = (shift?.slots ?? []).map((s) => ({ ...s, lines: s.lines.map(mapLine) }));
  const myAlerts = alerts.map((a) => ({
    ...a, tailorId: t.id, machine: t.machine,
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

export function buildFloor(now, overlay = emptyOverlay(), tailorState = null) {
  const liveId = tailorState?.tailorId && tailorState.shift !== undefined ? tailorState.tailorId : null;
  return ROSTER.map((t) => (t.id === liveId ? liveTailor(t, tailorState, overlay) : sampleTailor(t, now, overlay)));
}

const linesOf = (tailor) => tailor.slots.flatMap((s) => s.lines);

export function tailorTotals(tailor, slotFilter = null) {
  const slots = slotFilter == null ? tailor.slots : tailor.slots.filter((s) => new Date(s.endsAt).getHours() - 1 === slotFilter && !s.overtime);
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

// Pieces submitted per standard clock hour across the floor (S-03).
export function piecesByHour(floor) {
  const hours = [];
  for (let h = SCHEDULE.startHour; h < SCHEDULE.endHour; h++) {
    const qty = floor.reduce((acc, t) => acc + t.slots
      .filter((s) => !s.overtime && new Date(s.endsAt).getHours() - 1 === h)
      .flatMap((s) => s.lines).reduce((a, l) => a + l.qty, 0), 0);
    hours.push({ hour: h, qty });
  }
  return hours;
}

export function openAlerts(floor) {
  return floor.flatMap((t) => t.alerts.filter((a) => a.status === 'open').map((a) => ({ ...a, tailorName: t.name })))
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

export function fixAlert(overlay, alertId, now, by) {
  return { ...overlay, fixedAlerts: { ...overlay.fixedAlerts, [alertId]: { at: now, by } } };
}

// Active job order progress: earlier days (sample) + today's pieces on the floor.
export function jobProgress(floor, earlierPieces) {
  const ordered = JOB.items.reduce((a, i) => a + i.quantity, 0);
  const today = floor.reduce((a, t) => a + tailorTotals(t).submitted, 0);
  const done = earlierPieces + today;
  return { ordered, done, balance: Math.max(0, ordered - done) };
}

export { JOB };
