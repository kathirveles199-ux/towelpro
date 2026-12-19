// Admin rules (A-01 to A-10). Pure functions: no React, no storage.
// `store` is the admin's saved data: { jobOrders, activeBill, prices, priceLog, employees, log }.
import { SAMPLE_JOB_ORDERS, SAMPLE_ACTIVE_BILL, SAMPLE_PRICES } from '../shared/adminData.js';
import { ROSTER, pastSampleDay, pastDayOverlay, tailorTotals, emptyOverlay, buildFloor } from '../supervisor/floor.js';
import { machineTable, repairsFor, PERIODS, periodStart, billForDaysAgo } from '../supervisor/stage2.js';
import { atHour, HOUR_MS } from '../tailor/rules.js';
import { people, validatePersonExtras } from '../shared/settings.js';
import { attendanceDay } from '../shared/attendance.js';
import { machineTimeline, todaysMoves } from '../shared/machines.js';

const DAY_MS = 24 * HOUR_MS;
export const emptyStore = () => ({ jobOrders: SAMPLE_JOB_ORDERS, activeBill: SAMPLE_ACTIVE_BILL, prices: SAMPLE_PRICES, priceLog: [], employees: [], log: [] });
const logged = (store, entry) => [...(store.log ?? []), entry];

// ---------- money ----------
// Rupees typed by the admin → paise. Rates and prices must be above zero, at most two decimals.
export function rupeesToPaise(value, max) {
  const v = String(value ?? '').trim();
  if (!v) return { error: 'required' };
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return { error: 'positiveAmount' };
  if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) return { error: 'twoDecimals' };
  if (n > max) return { error: 'tooHigh' };
  return { paise: Math.round(n * 100) };
}

// ---------- job orders (A-03, A-04, BR-02, BR-06) ----------
export const STITCHES = ['1/4', '1/2', '3/4'];
// sides: stitched on 4 sides or 2 sides (from the bill); design: the towel's design name or code (optional).
export const SIDES = ['4', '2'];
export const blankItem = () => ({ name: '', towelType: '', dimensions: '', colours: '', quantity: '', sides: '4', design: '' });
export const blankJob = (today) => ({
  billNo: '', company: '', gstin: '', received: today, receivedTime: '', receivedBy: '', deadline: '',
  rates: { '1/4': '', '1/2': '', '3/4': '' }, items: [blankItem()],
});

// Errors keyed by field: 'billNo', 'deadline', 'rate.1/4', 'items.0.quantity', 'items' …
export function validateJobOrder(draft, jobs) {
  const e = {};
  const bill = draft.billNo.trim();
  if (!bill) e.billNo = 'required';
  else if (!/^[A-Za-z0-9/-]{1,20}$/.test(bill)) e.billNo = 'billFormat';
  else if (jobs.some((j) => j.billNo.toLowerCase() === bill.toLowerCase())) e.billNo = 'billTaken';
  if (!draft.company.trim()) e.company = 'required';
  // GST number of the company on the bill (optional): 15 characters, e.g. 33ABCDE1234F1Z5.
  if ((draft.gstin ?? '').trim() && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(draft.gstin.trim().toUpperCase())) e.gstin = 'gstinFormat';
  if (!draft.received) e.received = 'required';
  if (!draft.receivedBy.trim()) e.receivedBy = 'required';
  if (!draft.deadline) e.deadline = 'required';
  else if (draft.received && draft.deadline < draft.received) e.deadline = 'deadlineBeforeReceived';
  for (const s of STITCHES) { const r = rupeesToPaise(draft.rates[s], 10); if (r.error) e[`rate.${s}`] = r.error === 'tooHigh' ? 'rateTooHigh' : r.error; }
  if (!draft.items.length) e.items = 'needItem';
  draft.items.forEach((it, i) => {
    if (!it.towelType.trim()) e[`items.${i}.towelType`] = 'required';
    if (!SIDES.includes(String(it.sides ?? '4'))) e[`items.${i}.sides`] = 'required';
    if ((it.design ?? '').length > 40) e[`items.${i}.design`] = 'tooLong';
    if (!it.dimensions.trim()) e[`items.${i}.dimensions`] = 'required';
    if (!splitColours(it.colours).length) e[`items.${i}.colours`] = 'required';
    const q = String(it.quantity).trim();
    if (!q) e[`items.${i}.quantity`] = 'required';
    else if (!/^\d+$/.test(q) || Number(q) < 1) e[`items.${i}.quantity`] = 'wholeNumber';
    else if (Number(q) > 1000000) e[`items.${i}.quantity`] = 'tooHigh';
  });
  return e;
}

export const splitColours = (s) => String(s).split(',').map((c) => c.trim()).filter(Boolean);

// A new job order waits in the queue until the admin makes it active.
export function createJobOrder(store, draft, now, by) {
  if (Object.keys(validateJobOrder(draft, store.jobOrders)).length) throw new Error('Invalid job order');
  const bill = draft.billNo.trim();
  const job = {
    billNo: bill, company: draft.company.trim(), gstin: (draft.gstin ?? '').trim().toUpperCase(), received: draft.received, receivedTime: draft.receivedTime,
    receivedBy: draft.receivedBy.trim(), deadline: draft.deadline,
    stitchRates: STITCHES.map((s) => ({ stitch: s, ratePaise: rupeesToPaise(draft.rates[s], 10).paise })),
    items: draft.items.map((it, i) => ({
      id: `${bill}-${i + 1}`, name: it.name.trim() || `Item ${i + 1}`, towelType: it.towelType.trim(),
      dimensions: it.dimensions.trim(), colours: splitColours(it.colours), quantity: Number(it.quantity),
      sides: String(it.sides ?? '4'), design: (it.design ?? '').trim(),
    })),
    createdAt: now, createdBy: by,
  };
  return { ...store, jobOrders: [...store.jobOrders, job], log: logged(store, { at: now, by, action: 'createJob', billNo: bill }) };
}

// BR-06: the whole floor switches to this order. The previous active order stops taking new
// stitching; its dispatch can continue. Rates already saved on entries never change (BR-02).
export function makeActive(store, billNo, now, by) {
  const job = store.jobOrders.find((j) => j.billNo === billNo);
  if (!job || store.activeBill === billNo || job.cancelledAt) throw new Error('Cannot activate');
  const prev = store.activeBill;
  return {
    ...store,
    activeBill: billNo,
    // `replaced` lets a mistake be undone: Move back to queue makes `prev` active again.
    jobOrders: store.jobOrders.map((j) => (j.billNo === billNo ? { ...j, activatedAt: now, activatedBy: by, replaced: prev }
      : j.billNo === prev ? { ...j, stitchingEndedAt: now } : j)),
    log: logged(store, { at: now, by, action: 'makeActive', billNo, from: prev }),
  };
}

// Made active by mistake (client's decision, 18 Dec 2026): the order goes back to the queue and the
// order it replaced becomes active again. Pieces already entered on it stay recorded, at their rates.
export function canMoveBack(store, billNo) {
  const job = store.jobOrders.find((j) => j.billNo === billNo);
  const prev = job && store.jobOrders.find((j) => j.billNo === job.replaced);
  return !!(job && store.activeBill === billNo && prev && !prev.cancelledAt);
}
export function moveBackToQueue(store, billNo, now, by) {
  if (!canMoveBack(store, billNo)) throw new Error('Cannot move back');
  const job = store.jobOrders.find((j) => j.billNo === billNo);
  const prev = job.replaced;
  return {
    ...store,
    activeBill: prev,
    jobOrders: store.jobOrders.map((j) => {
      if (j.billNo === billNo) {
        const { activatedAt, activatedBy, replaced, ...rest } = j;
        return { ...rest, activeSpells: [...(j.activeSpells ?? []), { from: activatedAt, to: now, by: activatedBy }], movedBackAt: now, movedBackBy: by };
      }
      if (j.billNo === prev) { const { stitchingEndedAt, ...rest } = j; return rest; }
      return j;
    }),
    log: logged(store, { at: now, by, action: 'moveBack', billNo, activeAgain: prev }),
  };
}

// Only an order in the queue can be cancelled. It stays in the list, marked Cancelled, so the record is kept (BR-13).
export function cancelJob(store, billNo, reason, now, by) {
  const job = store.jobOrders.find((j) => j.billNo === billNo);
  if (!job || jobStatus(job, store.activeBill) !== 'queued') throw new Error('Only queued orders can be cancelled');
  return {
    ...store,
    jobOrders: store.jobOrders.map((j) => (j.billNo === billNo ? { ...j, cancelledAt: now, cancelledBy: by, cancelReason: reason.trim() } : j)),
    log: logged(store, { at: now, by, action: 'cancelJob', billNo, reason: reason.trim() }),
  };
}
// A cancellation made by mistake can be undone: the order returns to the queue.
export function restoreJob(store, billNo, now, by) {
  const job = store.jobOrders.find((j) => j.billNo === billNo);
  if (!job?.cancelledAt) throw new Error('Not cancelled');
  return {
    ...store,
    jobOrders: store.jobOrders.map((j) => { if (j.billNo !== billNo) return j; const { cancelledAt, cancelledBy, cancelReason, ...rest } = j; return rest; }),
    log: logged(store, { at: now, by, action: 'restoreJob', billNo }),
  };
}

export function jobStatus(job, activeBill, complete = false) {
  if (job.cancelledAt) return 'cancelled';
  if (job.billNo === activeBill) return 'active';
  if (!job.activatedAt) return 'queued';
  return complete ? 'complete' : 'stitchingDone';
}

// ---------- prices (A-06) ----------
export const PRICE_KEYS = ['thread', 'needle', 'oil'];
export function validatePrices(form) {
  const e = {};
  for (const k of PRICE_KEYS) { const r = rupeesToPaise(form[k], 100000); if (r.error) e[k] = r.error; }
  return e;
}
// New prices apply from now; the old ones are kept with their dates.
export function setPrices(store, form, now, by) {
  if (Object.keys(validatePrices(form)).length) throw new Error('Invalid prices');
  const prices = Object.fromEntries(PRICE_KEYS.map((k) => [k, rupeesToPaise(form[k], 100000).paise]));
  const old = store.prices ?? SAMPLE_PRICES;
  const changed = PRICE_KEYS.filter((k) => prices[k] !== old[k]);
  if (!changed.length) return store;
  return { ...store, prices, priceLog: [...(store.priceLog ?? []), { at: now, by, from: old, to: prices }],
    log: logged(store, { at: now, by, action: 'setPrices', changed }) };
}

// ---------- staff (A-09, A-10) ----------
// Everyone, sample and created, with the owner's changes from Settings (names, PINs, salaries, active).
export const staffList = (store) => people(store);

export const ROLE_PREFIX = { tailor: 'T', helper: 'H', supervisor: 'S' };
export function nextId(staff, role) {
  const p = ROLE_PREFIX[role];
  const n = Math.max(0, ...staff.filter((s) => s.id.startsWith(p)).map((s) => Number(s.id.slice(1)) || 0)) + 1;
  return `${p}${String(n).padStart(2, '0')}`;
}

export function validateEmployee(d, staff) {
  const e = {};
  if (!d.name.trim()) e.name = 'required';
  else if (d.name.trim().length > 40) e.name = 'tooLong';
  if (!ROLE_PREFIX[d.role]) e.role = 'required';
  const id = d.id.trim().toUpperCase();
  if (!id) e.id = 'required';
  else if (!new RegExp(`^${ROLE_PREFIX[d.role] ?? '[THS]'}\\d{2,3}$`).test(id)) e.id = 'idFormat';
  else if (staff.some((s) => s.id === id)) e.id = 'idTaken';
  if (!/^\d{4}$/.test(d.pin)) e.pin = 'pinFormat';
  const phone = d.phone.replace(/[\s-]/g, '').replace(/^\+?91/, '');
  if (!phone) e.phone = 'required';
  else if (!/^[6-9]\d{9}$/.test(phone)) e.phone = 'phoneFormat';
  // Helpers and supervisors are on a monthly salary (tailors are paid per piece).
  if (d.role !== 'tailor') { const r = rupeesToPaise(d.salary, 200000); if (r.error) e.salary = r.error; }
  return { ...e, ...validatePersonExtras({ joinedOn: d.joinedOn ?? '', designation: d.designation, photo: d.photo }, d.today ?? '9999-12-31') };
}

// Demo only: the PIN is kept in this browser. In production the server stores it scrambled (hashed)
// and nobody, including the admin, can read it back.
export function addEmployee(store, d, staff, now, by) {
  if (Object.keys(validateEmployee(d, staff)).length) throw new Error('Invalid employee');
  const emp = {
    id: d.id.trim().toUpperCase(), name: d.name.trim(), role: d.role,
    phone: d.phone.replace(/[\s-]/g, '').replace(/^\+?91/, ''), pin: d.pin, joinedAt: now, createdBy: by,
    joinedOn: d.joinedOn, designation: (d.designation ?? '').trim(), ...(d.photo ? { photo: d.photo } : {}),
    ...(d.role !== 'tailor' ? { salaryPaise: rupeesToPaise(d.salary, 200000).paise } : {}),
  };
  return { ...store, employees: [...(store.employees ?? []), emp], log: logged(store, { at: now, by, action: 'addEmployee', id: emp.id }) };
}

// ---------- the employee card's 9 items for a period (A-10) ----------
// Today comes from the live floor; earlier days are full sample days.
export function employeeCard(emp, floor, now, period, overlay = emptyOverlay(), jobs = SAMPLE_JOB_ORDERS) {
  const days = PERIODS[period] ?? 7;
  const from = periodStart(now, period);
  const base = { id: emp.id, name: emp.name, role: emp.role, phone: emp.phone ?? null, sample: !!emp.sample, photo: emp.photo ?? null, designation: emp.designation ?? '', joinedOn: emp.joinedOn ?? null };
  if (emp.role !== 'tailor') {
    // Helpers and supervisors: attendance is marked by the supervisor (S-16); sample presence here.
    // Present days from attendance: marked by the supervisor or owner (S-16), corrections included.
    const present = Array.from({ length: days }, (_, n) => atHour(now, 0) - n * DAY_MS)
      .filter((d) => attendanceDay(d, { now, floor: [], corrections: overlay.attendance ?? {} }).find((r) => r.id === emp.id)?.present).length;
    return { ...base, presentDays: present, salaryPaise: emp.salaryPaise ?? null, perDay: [], submitted: 0, approved: 0, returned: 0, earningsPaise: 0, machines: [], repairs: [] };
  }
  const rosterT = ROSTER.find((r) => r.id === emp.id);
  const today = floor.find((t) => t.id === emp.id);
  const perDay = [];
  for (let n = 0; n < days; n++) {
    const job = jobs.find((j) => j.billNo === billForDaysAgo(n)) ?? jobs[0];
    const day = n === 0 ? today : rosterT ? pastSampleDay(rosterT, atHour(now, 0) - n * DAY_MS, job) : null;
    if (!day || !day.present) continue;
    const lines = day.slots.flatMap((s) => s.lines);
    const byStitch = {};
    for (const l of lines) {
      const k = `${l.stitch}@${l.ratePaise}`;
      byStitch[k] = byStitch[k] ?? { stitch: l.stitch, ratePaise: l.ratePaise, pieces: 0, approved: 0 };
      byStitch[k].pieces += l.qty; byStitch[k].approved += l.approved ?? 0;
    }
    const tot = tailorTotals(day);
    perDay.push({ date: atHour(now, 0) - n * DAY_MS, ...tot, rates: Object.values(byStitch),
      earningsPaise: lines.reduce((a, l) => a + (l.approved ?? 0) * l.ratePaise, 0) });
  }
  const sum = (k) => perDay.reduce((a, d) => a + d[k], 0);
  const home = rosterT?.machine ?? today?.machine;
  const machines = [...new Set([home, ...(today ? machineTimeline(emp.id, home, todaysMoves(overlay.moves, now), atHour(now, 0), now).map((s) => s.machine) : [])].filter(Boolean))];
  const repairs = machines.flatMap((m) => repairsFor(m, now, period, floor, overlay).map((r) => ({ ...r, machine: m })))
    .filter((r) => r.at >= from);
  return { ...base, presentDays: perDay.length, perDay, submitted: sum('submitted'), approved: sum('approved'), returned: sum('returned'),
    earningsPaise: sum('earningsPaise'), salaryPaise: null, machines, repairs };
}

// ---------- dashboard costs (A-01) ----------
export function costSummary(floor, now, overlay, prices) {
  const lines = floor.flatMap((t) => t.slots.flatMap((s) => s.lines));
  const approved = lines.reduce((a, l) => a + (l.approved ?? 0), 0);
  const wagesPaise = lines.reduce((a, l) => a + (l.approved ?? 0) * l.ratePaise, 0);
  const rows = machineTable(floor, now, 'today', overlay, prices);
  const materialPaise = rows.reduce((a, r) => a + r.materialPaise, 0);
  const servicePaise = rows.reduce((a, r) => a + r.servicePaise, 0);
  const total = wagesPaise + materialPaise + servicePaise;
  return { wagesPaise, materialPaise, servicePaise, totalPaise: total, approved, perPiecePaise: approved ? Math.round(total / approved) : null };
}

// Admin's view of an earlier day on the floor (A-02, full history): read-only.
export const floorOnDay = (dayStart, job) => buildFloor(dayStart + 21 * HOUR_MS, pastDayOverlay(dayStart), null, job);

// A queued order can still be corrected (nothing has been stitched on it yet).
// The bill number stays the same once saved; item ids are rebuilt from it.
export function jobToDraft(job) {
  return {
    billNo: job.billNo, company: job.company, gstin: job.gstin ?? '', received: job.received, receivedTime: job.receivedTime ?? '',
    receivedBy: job.receivedBy, deadline: job.deadline,
    rates: Object.fromEntries(job.stitchRates.map((r) => [r.stitch, (r.ratePaise / 100).toFixed(2)])),
    items: job.items.map((i) => ({ name: i.name, towelType: i.towelType, dimensions: i.dimensions, colours: i.colours.join(', '), quantity: String(i.quantity), sides: i.sides ?? '4', design: i.design ?? '' })),
  };
}
export function updateQueuedJob(store, billNo, draft, now, by) {
  const old = store.jobOrders.find((j) => j.billNo === billNo);
  if (!old || jobStatus(old, store.activeBill) !== 'queued') throw new Error('Only queued orders can be edited');
  const others = store.jobOrders.filter((j) => j.billNo !== billNo);
  const d = { ...draft, billNo };
  if (Object.keys(validateJobOrder(d, others)).length) throw new Error('Invalid job order');
  // An order that was active once may have pieces entered on its items: those items cannot be removed.
  if (old.activeSpells?.length && draft.items.length < old.items.length) throw new Error('Items with pieces cannot be removed');
  const rebuilt = createJobOrder({ ...store, jobOrders: others }, d, old.createdAt, old.createdBy).jobOrders.at(-1);
  // Keep item ids by position, so entries already made still point to their item.
  const used = new Set(old.items.map((i) => i.id));
  let n = old.items.length;
  const items = rebuilt.items.map((it, i) => {
    if (old.items[i]) return { ...it, id: old.items[i].id };
    do { n += 1; } while (used.has(`${billNo}-${n}`));
    return { ...it, id: `${billNo}-${n}` };
  });
  const { activeSpells, movedBackAt, movedBackBy } = old;
  return {
    ...store,
    jobOrders: store.jobOrders.map((j) => (j.billNo === billNo
      ? { ...rebuilt, items, editedAt: now, editedBy: by, ...(activeSpells ? { activeSpells, movedBackAt, movedBackBy } : {}) } : j)),
    log: logged(store, { at: now, by, action: 'editJob', billNo }),
  };
}
