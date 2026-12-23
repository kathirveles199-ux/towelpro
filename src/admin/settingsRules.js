// Settings & Masters rules (A-15). Pure functions over the admin store; each change is logged (BR-13).
import { DEFAULT_COLUMNS, DEFAULT_LISTS, LIST_KEYS, DEFAULT_SHIFT, DEFAULT_SHIFTS, people, roster, floorColumns, scheduleOn, shiftList, shiftHours, validatePersonExtras } from '../shared/settings.js';
import { validatePay, payFields } from './rules.js';
import { pinProblem } from '../shared/pin.js';

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const S = (store) => store.settings ?? {};
const withSettings = (store, patch, entry) => ({
  ...store,
  settings: { ...S(store), ...patch },
  log: [...(store.log ?? []), entry],
});

// ---------- Pick lists (towel types, sizes, colours, companies) ----------
export function validateListValue(store, key, value) {
  const v = String(value ?? '').trim();
  if (!LIST_KEYS.includes(key)) return 'unknownList';
  if (!v) return 'required';
  if (v.length > 40) return 'tooLong';
  if ((S(store).lists?.[key] ?? DEFAULT_LISTS[key]).some((x) => x.toLowerCase() === v.toLowerCase())) return 'alreadyListed';
  return null;
}
export function addListValue(store, key, value, now, by) {
  if (validateListValue(store, key, value)) throw new Error('Invalid list value');
  const cur = S(store).lists?.[key] ?? DEFAULT_LISTS[key];
  return withSettings(store, { lists: { ...(S(store).lists ?? {}), [key]: [...cur, String(value).trim()] } }, { at: now, by, action: 'addListValue', key, value: String(value).trim() });
}
// Removing a value only hides it for new job orders; orders that use it keep it.
export function removeListValue(store, key, value, now, by) {
  const cur = S(store).lists?.[key] ?? DEFAULT_LISTS[key];
  if (!cur.includes(value)) throw new Error('Not listed');
  return withSettings(store, { lists: { ...(S(store).lists ?? {}), [key]: cur.filter((x) => x !== value) } }, { at: now, by, action: 'removeListValue', key, value });
}

// ---------- Machines and floor layout ----------
const cols = (store) => S(store).columns ?? DEFAULT_COLUMNS;
export function nextMachineId(store) {
  const all = [...cols(store).flat(), ...(S(store).retired ?? [])];
  const n = Math.max(0, ...all.map((m) => Number(m.slice(1)) || 0)) + 1;
  return `M${pad(n)}`;
}
export function addMachine(store, col, now, by) {
  const c = cols(store);
  if (col < 0 || col >= c.length) throw new Error('No such column');
  const m = nextMachineId(store);
  return withSettings(store, { columns: c.map((x, i) => (i === col ? [...x, m] : x)) }, { at: now, by, action: 'addMachine', machine: m, col });
}
// Move a machine within or between columns: dir = 'up' | 'down' | 'left' | 'right'.
export function moveMachine(store, m, dir, now, by) {
  const c = cols(store).map((x) => [...x]);
  const ci = c.findIndex((x) => x.includes(m));
  if (ci < 0) throw new Error('Not on the floor');
  const ri = c[ci].indexOf(m);
  if (dir === 'up' || dir === 'down') {
    const to = dir === 'up' ? ri - 1 : ri + 1;
    if (to < 0 || to >= c[ci].length) return store;
    [c[ci][ri], c[ci][to]] = [c[ci][to], c[ci][ri]];
  } else {
    const tc = dir === 'left' ? ci - 1 : ci + 1;
    if (tc < 0 || tc >= c.length) return store;
    c[ci].splice(ri, 1);
    c[tc].splice(Math.min(ri, c[tc].length), 0, m);
  }
  return withSettings(store, { columns: c }, { at: now, by, action: 'moveMachine', machine: m, dir });
}
export function addColumn(store, now, by) {
  if (cols(store).length >= 6) throw new Error('At most 6 columns');
  return withSettings(store, { columns: [...cols(store), []] }, { at: now, by, action: 'addColumn' });
}
export function removeColumn(store, col, now, by) {
  const c = cols(store);
  if (c[col]?.length !== 0 || c.length <= 1) throw new Error('Only an empty column can be removed');
  return withSettings(store, { columns: c.filter((_, i) => i !== col) }, { at: now, by, action: 'removeColumn', col });
}
// A machine leaves the floor (sold, scrapped). It must have no tailor assigned first.
export function retireMachine(store, m, now, by) {
  if (roster(store).some((t) => t.machine === m)) throw new Error('Assign the tailor to another machine first');
  const c = cols(store);
  if (!c.flat().includes(m)) throw new Error('Not on the floor');
  return withSettings(store, { columns: c.map((x) => x.filter((y) => y !== m)), retired: [...(S(store).retired ?? []), m] },
    { at: now, by, action: 'retireMachine', machine: m });
}

// Which tailor normally works on a machine. One tailor per machine: if it is taken, the two swap
// (the other tailor gets this tailor's old machine, or none).
export function assignMachine(store, tailorId, machine, now, by) {
  const team = roster(store);
  const all = people(store).filter((p) => p.role === 'tailor' && p.active);
  if (!all.some((p) => p.id === tailorId)) throw new Error('Not an active tailor');
  if (machine && !floorColumns(store).flat().includes(machine)) throw new Error('Not on the floor');
  const mine = team.find((t) => t.id === tailorId)?.machine ?? null;
  const other = machine ? team.find((t) => t.machine === machine && t.id !== tailorId) : null;
  const assign = { ...(S(store).assign ?? {}), [tailorId]: machine ?? null };
  if (other) assign[other.id] = mine;
  return withSettings(store, { assign }, { at: now, by, action: 'assignMachine', tailorId, machine, swappedWith: other?.id ?? null });
}

// ---------- People: details, PIN, salary, active ----------
export function validateUserEdit(p, form) {
  const e = {};
  if (!form.name.trim()) e.name = 'required';
  else if (form.name.trim().length > 40) e.name = 'tooLong';
  const phone = (form.phone ?? '').replace(/[\s-]/g, '').replace(/^\+?91/, '');
  if (phone && !/^[6-9]\d{9}$/.test(phone)) e.phone = 'phoneFormat';
  { const bad = validatePay(p.role, form.salary); if (bad) e.salary = bad; }
  return { ...e, ...validatePersonExtras({ joinedOn: form.joinedOn ?? p.joinedOn ?? '', designation: form.designation, photo: form.photo }, form.today ?? '9999-12-31') };
}
const patchUser = (store, id, patch, entry) => withSettings(store, { users: { ...(S(store).users ?? {}), [id]: { ...(S(store).users?.[id] ?? {}), ...patch } } }, entry);
// Lets tailors correct today's saved hours while they are still learning (client, 23 Dec 2026).
export const setUnlockEntries = (store, on, now, by) => withSettings(store, { unlockEntries: !!on }, { at: now, by, action: on ? 'unlockEntries' : 'lockEntries' });

export function updateUser(store, id, form, now, by) {
  const p = people(store).find((x) => x.id === id);
  if (!p || Object.keys(validateUserEdit(p, form)).length) throw new Error('Invalid details');
  const phone = (form.phone ?? '').replace(/[\s-]/g, '').replace(/^\+?91/, '');
  return patchUser(store, id, {
    name: form.name.trim(), phone: phone || null, ...payFields(p.role, form.salary),
    ...(form.joinedOn ? { joinedOn: form.joinedOn } : {}), ...(form.designation !== undefined ? { designation: form.designation.trim() } : {}),
    ...(form.photo !== undefined ? { photo: form.photo || null } : {}),
    ...(form.shiftId && shiftList(store).some((x) => x.id === form.shiftId) ? { shiftId: form.shiftId } : {}),
  },
    { at: now, by, action: 'editUser', id });
}
// Only the owner resets PINs (client's decision 21 Dec 2026). 6 digits, not easy to guess.
// Demo: the PIN is kept in the browser. In production the server stores it scrambled (hashed).
export function resetPin(store, id, pin, now, by) {
  if (pinProblem(pin)) throw new Error('PIN must be 6 digits and not easy to guess');
  if (!people(store).some((p) => p.id === id)) throw new Error('No such person');
  return patchUser(store, id, { pin }, { at: now, by, action: 'resetPin', id });
}
// Someone who leaves is deactivated, not deleted: their history stays. A tailor's machine is freed.
export function setActive(store, id, active, now, by) {
  const p = people(store).find((x) => x.id === id);
  if (!p) throw new Error('No such person');
  let next = patchUser(store, id, { active }, { at: now, by, action: active ? 'reactivate' : 'deactivate', id });
  if (!active && p.role === 'tailor') next = { ...next, settings: { ...S(next), assign: { ...(S(next).assign ?? {}), [id]: null } } };
  return next;
}

// ---------- Shifts (client's decisions, 20 Dec 2026) ----------
// Several named shifts (Day, Night, …). Any start and end hour; a shift may cross midnight (end before
// start: 9 pm – 6 am). Length 4 to 14 hours. Its work belongs to the date it started.
export function validateShift(f) {
  const e = {};
  const s = Number(f.startHour); const en = Number(f.endHour);
  if (f.startHour === '' || f.startHour == null || !Number.isInteger(s) || s < 0 || s > 23) e.startHour = 'startRange';
  if (f.endHour === '' || f.endHour == null || !Number.isInteger(en) || en < 0 || en > 23) e.endHour = 'endRange';
  if (!e.startHour && !e.endHour) {
    const len = shiftHours({ startHour: s, endHour: en });
    if (len < 4 || len > 14) e.endHour = 'shiftLength';
  }
  if (f.name !== undefined) {
    if (!f.name.trim()) e.name = 'required';
    else if (f.name.trim().length > 20) e.name = 'tooLong';
  }
  return e;
}
// New timings apply from the next day, so a shift already running is never cut short.
export function setShift(store, f, now, by, shiftId = 'D') {
  if (Object.keys(validateShift(f)).length) throw new Error('Invalid shift');
  const to = { startHour: Number(f.startHour), endHour: Number(f.endHour) };
  const from = dayKey(now + 24 * 3600000);
  let next = store;
  const cur = scheduleOn(now + 24 * 3600000, store, shiftId);
  if (cur.startHour !== to.startHour || cur.endHour !== to.endHour) {
    const shifts = [...(S(store).shifts ?? []).filter((x) => !(x.from === from && (x.shiftId ?? 'D') === shiftId)), { from, shiftId, ...to, at: now, by }];
    next = withSettings(next, { shifts }, { at: now, by, action: 'setShift', shiftId, from, ...to });
  }
  const name = f.name?.trim();
  const old = shiftList(store).find((x) => x.id === shiftId);
  if (name && old && name !== old.name) {
    next = withSettings(next, { shiftNames: { ...(S(next).shiftNames ?? {}), [shiftId]: name } }, { at: now, by, action: 'renameShift', shiftId, name });
  }
  return next;
}
// The latest overtime time for a shift (owner, 23 Dec 2026). '' = no limit. Applies from today; hours a
// tailor has already added stay.
export function setOvertimeLimit(store, value, now, by, shiftId = 'D') {
  const hour = value === '' || value == null ? null : Number(value);
  if (hour != null) {
    const sch = scheduleOn(now, store, shiftId);
    // From the end of the shift (no overtime) to 2 hours before it starts again.
    if (!Number.isInteger(hour) || hour < 0 || hour > 23 || (hour - sch.endHour + 24) % 24 > 22 - shiftHours(sch)) throw new Error('Invalid overtime limit');
  }
  const from = dayKey(now);
  const otLimits = [...(S(store).otLimits ?? []).filter((x) => !(x.from === from && x.shiftId === shiftId)), { from, shiftId, hour, at: now, by }];
  return withSettings(store, { otLimits }, { at: now, by, action: 'setOvertimeLimit', shiftId, from, hour });
}
// A new shift: its timings apply from tomorrow (it starts with them as its defaults).
export function addShift(store, f, now, by) {
  if (Object.keys(validateShift({ ...f, name: f.name ?? '' })).length) throw new Error('Invalid shift');
  const ids = new Set([...DEFAULT_SHIFTS, ...(S(store).shiftList ?? [])].map((x) => x.id));
  let n = 1; while (ids.has(`S${n}`)) n++;
  const sh = { id: `S${n}`, name: f.name.trim(), startHour: Number(f.startHour), endHour: Number(f.endHour) };
  return withSettings(store, { shiftList: [...(S(store).shiftList ?? []), sh] }, { at: now, by, action: 'addShift', ...sh });
}
// A shift with nobody on it can be removed (at least one shift stays). Its history stays in the log.
export const tailorsOnShift = (store, shiftId) => people(store).filter((p) => p.role === 'tailor' && p.active && (p.shiftId ?? 'D') === shiftId).length;
export function removeShift(store, shiftId, now, by) {
  if (tailorsOnShift(store, shiftId) > 0 || shiftList(store).length <= 1) throw new Error('Shift in use');
  return withSettings(store, { shiftsRemoved: [...(S(store).shiftsRemoved ?? []), shiftId] }, { at: now, by, action: 'removeShift', shiftId });
}
export { DEFAULT_SHIFT };
