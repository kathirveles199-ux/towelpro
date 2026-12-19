// Settings & Masters (A-15): the owner's settings that every mode follows.
// Shift timings, floor layout, which tailor works on which machine, people (names, phones, PINs,
// salaries, active or not) and the pick lists used on job orders.
//
// Saved by the admin in the shared admin data (ADMIN_KEY). Every mode keeps a live copy here,
// refreshed when the admin changes something in another tab. In production the server provides them.
import { readJSON, subscribe } from './bus.js';
import { ADMIN_KEY } from './adminData.js';

const pad = (n) => String(n).padStart(2, '0');
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => `M${pad(a + i)}`);

// ---------- Defaults (today's factory, confirmed Dec 2026) ----------
export const DEFAULT_SHIFT = { startHour: 9, endHour: 18 };
export const DEFAULT_COLUMNS = [range(1, 7), range(8, 14), range(15, 20)];

// SAMPLE PEOPLE ONLY: invented names. PINs exist only for the demo accounts.
const TAILOR_NAMES = ['Lakshmi', 'Selvi', 'Kavitha', 'Ramesh', 'Saranya', 'Muthu', 'Geetha', 'Vijaya', 'Anitha', 'Prakash',
  'Revathi', 'Murugan', 'Jaya', 'Senthil', 'Malar', 'Bharathi', 'Kumar', 'Deepa', 'Sathya', 'Mani'];
const DEMO_PINS = { T07: '1234', T12: '4321', S01: '5678' };
export const SAMPLE_PEOPLE = [
  ...TAILOR_NAMES.map((name, i) => ({ id: `T${pad(i + 1)}`, name, role: 'tailor', machine: `M${pad(i + 1)}` })),
  { id: 'S01', name: 'Selvam', role: 'supervisor', salaryPaise: 2200000 },
  { id: 'S02', name: 'Bhuvana', role: 'supervisor', salaryPaise: 2000000 },
  { id: 'H01', name: 'Pavithra', role: 'helper', salaryPaise: 1200000 },
  { id: 'H02', name: 'Sumathi', role: 'helper', salaryPaise: 1150000 },
  { id: 'H03', name: 'Ravi', role: 'helper', salaryPaise: 1200000 },
  { id: 'H04', name: 'Kannan', role: 'helper', salaryPaise: 1100000 },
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
    if (typeof window !== 'undefined') subscribe(ADMIN_KEY, (v) => { cache = v ?? {}; });
  }
  return cache;
}
// The admin page calls this after each save (a tab does not hear its own changes); tests use it too.
export function setLiveStore(s) { cache = s ?? {}; }
const settingsOf = (s) => s?.settings ?? {};

// ---------- Shift timings ----------
const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
// Shift changes take effect from a date (the admin's change applies from the next day),
// so a shift already running is never cut short.
export function scheduleOn(t, s = store()) {
  const day = dayKey(t);
  let cur = DEFAULT_SHIFT;
  for (const ch of [...(settingsOf(s).shifts ?? [])].sort((a, b) => a.from.localeCompare(b.from) || a.at - b.at)) {
    if (ch.from <= day) cur = { startHour: ch.startHour, endHour: ch.endHour };
  }
  return cur;
}

// ---------- Floor layout ----------
export const floorColumns = (s = store()) => settingsOf(s).columns ?? DEFAULT_COLUMNS;
export const allMachines = (s = store()) => floorColumns(s).flat();

// ---------- People ----------
// Everyone: sample people and those the admin created, with the admin's changes applied.
export function people(s = store()) {
  const edits = settingsOf(s).users ?? {};
  const created = (s?.employees ?? []).map((e) => ({ ...e, sample: false, active: true }));
  return [...SAMPLE_PEOPLE, ...created].map((p) => ({ ...p, ...(edits[p.id] ?? {}) }));
}

// Tailors with the machine they normally work on (their home machine).
// The admin's assignments override the sample ones; a machine has at most one tailor.
export function roster(s = store()) {
  const assign = settingsOf(s).assign ?? {};
  const onFloor = new Set(allMachines(s));
  return people(s)
    .filter((p) => p.role === 'tailor' && p.active)
    .map((p) => ({ id: p.id, name: p.name, machine: assign[p.id] !== undefined ? assign[p.id] : (p.machine ?? null), sample: p.sample }))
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
