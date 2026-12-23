// Settings & Masters (A-15): the owner's settings that every mode follows.
// Shift timings, floor layout, which tailor works on which machine, people (names, phones, PINs,
// salaries, active or not) and the pick lists used on job orders.
//
// Saved by the admin in the shared admin data (ADMIN_KEY). Every mode keeps a live copy here,
// refreshed when the admin changes something in another tab. In production the server provides them.
import { readJSON, subscribe } from './bus.js';
import { ADMIN_KEY } from './adminData.js';
import { USES_SERVER } from './api.js';

const pad = (n) => String(n).padStart(2, '0');
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => `M${pad(a + i)}`);

// ---------- Defaults (today's factory, confirmed Dec 2026) ----------
export const DEFAULT_SHIFT = { startHour: 9, endHour: 18 };
// One shift, Day 9 am – 6 pm (client's decision 21 Dec 2026: there is no night shift; work after 6 pm is
// overtime, any time until the next morning). The owner can still edit its timings, and add another shift
// if the factory ever runs one (a shift may cross midnight; its work belongs to the date it started).
export const DEFAULT_SHIFTS = [
  { id: 'D', name: 'Day', startHour: 9, endHour: 18 },
];
// How early a tailor may start before the shift (they join its first hour), and so where overtime on the
// previous occurrence stops: overtime runs until 2 hours before the next start (about 22 hours after start).
export const EARLY_START_H = 2;
export const DEFAULT_COLUMNS = [range(1, 7), range(8, 14), range(15, 20)];

// SAMPLE PEOPLE ONLY: invented names. PINs exist only for the demo accounts.
const TAILOR_NAMES = ['Lakshmi', 'Selvi', 'Kavitha', 'Ramesh', 'Saranya', 'Muthu', 'Geetha', 'Vijaya', 'Anitha', 'Prakash',
  'Revathi', 'Murugan', 'Jaya', 'Senthil', 'Malar', 'Bharathi', 'Kumar', 'Deepa', 'Sathya', 'Mani'];
const DEMO_PINS = { T07: '124680', T12: '432197', S01: '567809' };
export const SAMPLE_PEOPLE = [
  ...TAILOR_NAMES.map((name, i) => ({ id: `T${pad(i + 1)}`, name, role: 'tailor', machine: `M${pad(i + 1)}` })),
  { id: 'S01', name: 'Selvam', role: 'supervisor', salaryPaise: 2200000 },
  { id: 'S02', name: 'Bhuvana', role: 'supervisor', salaryPaise: 2000000 },
  // Helpers are paid a daily wage (client, 21 Dec 2026). SAMPLE amounts.
  { id: 'H01', name: 'Pavithra', role: 'helper', dailyWagePaise: 50000 },
  { id: 'H02', name: 'Sumathi', role: 'helper', dailyWagePaise: 48000 },
  { id: 'H03', name: 'Ravi', role: 'helper', dailyWagePaise: 50000 },
  { id: 'H04', name: 'Kannan', role: 'helper', dailyWagePaise: 46000 },
].map((p, i) => ({
  ...p, sample: true, active: true, ...(DEMO_PINS[p.id] ? { pin: DEMO_PINS[p.id] } : {}),
  // SAMPLE joining dates and designations.
  joinedOn: `20${18 + (i % 7)}-${pad(1 + ((i * 5) % 12))}-${pad(1 + ((i * 7) % 27))}`,
  designation: p.role === 'tailor' ? (i % 4 === 0 ? 'Senior tailor' : 'Tailor') : p.role === 'helper' ? 'Helper (finishing)' : 'Floor supervisor',
}));

// Pick lists for job order items, seeded from the sample orders.
export const DEFAULT_LISTS = {
  towelTypes: ['Bath towel', 'Hand towel', 'Face towel'],
  sizes: ['30 × 60 in', '27 × 54 in', '16 × 24 in', '12 × 12 in'],
  colours: ['White', 'Navy', 'Maroon', 'Grey', 'Blue', 'Beige'],
  companies: ['Sample Textiles', 'Sample Home Linen'],
  // Factory expenses counted in the cost of a piece (owner's change, 22 Dec 2026).
  expenses: ['EB bill', 'Rent', 'Tea', 'Fuel'],
  // Machine parts that get changed, maintained or repaired (owner's notes, page 4).
  parts: ['Bobbin', 'Bobbin case', 'Presser foot', 'Feed dogs', 'Needle plate', 'Thread tension spring set',
    'Needle clamp screw', 'Thread guide', 'Drive belt', 'Rotary hook assembly', 'Oil filter', 'Needle bar',
    'Take-up lever', 'Needle brush bar', 'Electrical switch and cables', 'Motor bearings', 'Main shaft bearings',
    'Pedal and connection parts'],
};
export const LIST_KEYS = Object.keys(DEFAULT_LISTS);

// ---------- Live copy ----------
let cache;
function store() {
  if (cache === undefined) {
    cache = readJSON(ADMIN_KEY) ?? {};
    if (USES_SERVER) cache = { ...cache, fromServer: true }; // filled from the server as soon as it answers
    else if (typeof window !== 'undefined') subscribe(ADMIN_KEY, (v) => { cache = v ?? {}; });
  }
  return cache;
}
// The admin page calls this after each save (a tab does not hear its own changes); tests use it too.
export function setLiveStore(s) { cache = s ?? {}; }
const settingsOf = (s) => s?.settings ?? {};

// ---------- Shift timings ----------
const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
// Shift changes take effect from a date (the admin's change applies from the next day),
// so a shift already running is never cut short. Changes saved before 20 Dec have no shiftId: Day.
export function scheduleOn(t, s = store(), shiftId = 'D') {
  const day = dayKey(t);
  const base = shiftList(s).find((x) => x.id === shiftId) ?? DEFAULT_SHIFTS[0];
  let cur = { startHour: base.startHour, endHour: base.endHour };
  for (const ch of [...(settingsOf(s).shifts ?? [])].filter((c) => (c.shiftId ?? 'D') === shiftId).sort((a, b) => a.from.localeCompare(b.from) || a.at - b.at)) {
    if (ch.from <= day) cur = { startHour: ch.startHour, endHour: ch.endHour };
  }
  return cur;
}

// The shifts the owner has: defaults (with renames) plus added ones, without removed ones.
// startHour/endHour here are the defaults; the timings for a date come from scheduleOn.
export function shiftList(s = store()) {
  const st = settingsOf(s);
  const names = st.shiftNames ?? {};
  const removed = new Set(st.shiftsRemoved ?? []);
  return [...DEFAULT_SHIFTS, ...(st.shiftList ?? [])].filter((x) => !removed.has(x.id)).map((x) => ({ ...x, name: names[x.id] ?? x.name }));
}

export const shiftHours = (sch) => (((sch.endHour - sch.startHour) % 24) + 24) % 24 || 24;
const H = 3600000;
const midnight = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const addDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };

// The latest time the owner allows overtime (23 Dec 2026), as a clock hour; null = no limit set.
// Unlike shift timings it applies from the day it is set, so the owner can extend today's overtime.
export function overtimeLimitOn(t, s = store(), shiftId = 'D') {
  const day = dayKey(t);
  const list = (settingsOf(s).otLimits ?? []).filter((c) => c.shiftId === shiftId && c.from <= day).sort((a, b) => a.from.localeCompare(b.from) || a.at - b.at);
  return list.at(-1)?.hour ?? null;
}
// When overtime stops: the owner's limit, never later than 2 hours before the next start. A limit hour that
// falls inside the shift means no overtime.
function overtimeStop(end, nextStart, endHour, limit) {
  const latest = nextStart - EARLY_START_H * H;
  if (limit == null) return latest;
  const t = end + ((limit - endHour + 24) % 24) * H;
  return t > latest ? end : t;
}

// The occurrence of a shift that time t belongs to: the latest one starting at or before t + 2 hours.
// { day: midnight of its start date, start, end, otEnd (overtime stops 2 h before the next start), startHour, endHour }.
// `schedFor(dayStart)` gives the timings in force on a start date (fixed timings in tests).
export function occurrenceOf(t, schedFor, limitFor = () => null) {
  const d0 = midnight(t);
  for (const n of [1, 0, -1, -2]) {
    const day = addDays(d0, n);
    const sch = schedFor(day);
    const start = day + sch.startHour * H;
    if (start - EARLY_START_H * H <= t) {
      const next = addDays(day, 1);
      const nextStart = next + schedFor(next).startHour * H;
      const end = start + shiftHours(sch) * H;
      return { day, start, end, otEnd: overtimeStop(end, nextStart, sch.endHour, limitFor(day)), ...sch };
    }
  }
  return null;
}
export const shiftAt = (t, shiftId = 'D', s = store()) => occurrenceOf(t, (day) => scheduleOn(day, s, shiftId), (day) => overtimeLimitOn(day, s, shiftId));
// The occurrence that starts on a given date (attendance and history by the shift's start date).
export function shiftOnDay(dayStart, shiftId = 'D', s = store()) {
  const sch = scheduleOn(dayStart, s, shiftId);
  const start = midnight(dayStart) + sch.startHour * H;
  const nextStart = addDays(midnight(dayStart), 1) + scheduleOn(addDays(dayStart, 1), s, shiftId).startHour * H;
  const end = start + shiftHours(sch) * H;
  return { day: midnight(dayStart), start, end, otEnd: overtimeStop(end, nextStart, sch.endHour, overtimeLimitOn(dayStart, s, shiftId)), ...sch };
}
// The shift running (or most recently started) at time t, for screens that show one shift at a time.
export function currentShift(t, s = store()) {
  return shiftList(s).map((x) => ({ ...x, occ: shiftAt(t, x.id, s) })).sort((a, b) => b.occ.start - a.occ.start)[0];
}

// ---------- Floor layout ----------
export const floorColumns = (s = store()) => settingsOf(s).columns ?? DEFAULT_COLUMNS;
export const allMachines = (s = store()) => floorColumns(s).flat();

// ---------- People ----------
// Everyone: sample people and those the admin created, with the admin's changes applied.
export function people(s = store()) {
  const edits = settingsOf(s).users ?? {};
  const created = (s?.employees ?? []).map((e) => ({ ...e, sample: false, active: true }));
  // Factory build: only the people the server has. The sample people never stand in.
  const base = s?.fromServer ? [...(s.people ?? []), ...created] : [...SAMPLE_PEOPLE, ...created];
  return base.map((p) => ({ ...p, ...(edits[p.id] ?? {}) }));
}

// Tailors with the machine they normally work on (their home machine).
// The admin's assignments override the sample ones; a machine has at most one tailor.
export function roster(s = store()) {
  const assign = settingsOf(s).assign ?? {};
  const onFloor = new Set(allMachines(s));
  return people(s)
    .filter((p) => p.role === 'tailor' && p.active)
    .map((p) => ({ id: p.id, name: p.name, machine: assign[p.id] !== undefined ? assign[p.id] : (p.machine ?? null), sample: p.sample, shiftId: p.shiftId ?? 'D' }))
    .filter((t) => t.machine && onFloor.has(t.machine));
}

// Demo sign-in: an active person of that role whose PIN matches. In production the server checks it.
export function signInCheck(role, id, pin, s = store()) {
  const p = people(s).find((x) => x.id === String(id).trim().toUpperCase() && x.role === role);
  if (!p || !p.active || !p.pin || p.pin !== pin) return null;
  const home = roster(s).find((t) => t.id === p.id);
  // A tailor works on a machine: one without a machine yet cannot start (the supervisor or admin assigns it).
  if (role === 'tailor' && !home) return { error: 'noMachine' };
  return { id: p.id, name: p.name, machine: home?.machine ?? null };
}

// The tailor signed in on this device, as the owner's settings have them now.
export const tailorById = (id, s = store()) => roster(s).find((t) => t.id === id) ?? null;

// ---------- Pick lists ----------
export const lists = (s = store()) => ({ ...DEFAULT_LISTS, ...(settingsOf(s).lists ?? {}) });

// The live copy, for screens that need other admin data (e.g. the last stock price of a part).
export const liveStore = () => store();

// Checks for joining date, designation and photo (Create employee and Settings → People).
export function validatePersonExtras(f, today) {
  const e = {};
  if (!f.joinedOn) e.joinedOn = 'required';
  else if (f.joinedOn > today) e.joinedOn = 'futureDate';
  if ((f.designation ?? '').trim().length > 30) e.designation = 'tooLong';
  if (f.photo && (!/^data:image\/(jpeg|png|webp);base64,/.test(f.photo) || f.photo.length > 90000)) e.photo = 'photoTooBig';
  return e;
}
