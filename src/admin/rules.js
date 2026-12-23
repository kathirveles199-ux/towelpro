// Admin rules (A-01 to A-10). Pure functions: no React, no storage.
// `store` is the admin's saved data: { jobOrders, activeBills, employees, stock, settings, log }.
import { SAMPLE_JOB_ORDERS, SAMPLE_ACTIVE_BILLS } from '../shared/adminData.js';
import { dateKey } from '../shared/attendance.js';
import { serverDays, serverPieces } from '../shared/serverDays.js';
import { USES_SERVER } from '../shared/api.js';
import { ROSTER, pastSampleDay, pastDayOverlay, tailorTotals, emptyOverlay, buildFloor, serverDay } from '../supervisor/floor.js';
import { machineTable, repairsFor, jobsOnDay } from '../supervisor/stage2.js';
import { atHour, HOUR_MS, itemRates } from '../tailor/rules.js';
import { periodRange, daysBetween } from '../shared/period.js';
import { issuedIn } from '../shared/stock.js';
import { expenseShare, expensesOf, expenseGaps } from '../shared/expenses.js';
import { people, validatePersonExtras } from '../shared/settings.js';
import { lineBill } from '../shared/orders.js';
import { attendanceDay } from '../shared/attendance.js';
import { pinProblem } from '../shared/pin.js';
import { machineTimeline, todaysMoves } from '../shared/machines.js';

const DAY_MS = 24 * HOUR_MS;
export const emptyStore = () => ({ jobOrders: SAMPLE_JOB_ORDERS, activeBills: SAMPLE_ACTIVE_BILLS, employees: [], log: [] });
// Saved before 20 Dec 2026 the store had one `activeBill`; now `activeBills` (several orders at once).
export const activeBillsOf = (store) => store.activeBills ?? (store.activeBill ? [store.activeBill] : []);
const withActive = (store, bills) => { const { activeBill, ...rest } = store; return { ...rest, activeBills: bills }; };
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

// ---------- pay (21 Dec 2026) ----------
// Tailors: per piece. Helpers: a daily wage, paid for each present day (attendance only).
// Supervisors: a monthly salary. The form's one amount field means the right one for the role.
export const PAY = {
  helper: { field: 'dailyWagePaise', max: 5000, per: 'day' },
  supervisor: { field: 'salaryPaise', max: 200000, per: 'month' },
};
export function payOf(p) {
  const rule = PAY[p?.role];
  if (!rule) return null;
  return { per: rule.per, paise: p[rule.field] ?? null };
}
// A supervisor's salary may be left blank (client, 23 Dec 2026). A helper's daily wage is still needed.
const leftBlank = (role, amount) => role === 'supervisor' && !String(amount ?? '').trim();
export const validatePay = (role, amount) => (PAY[role] && !leftBlank(role, amount) ? rupeesToPaise(amount, PAY[role].max).error ?? null : null);
export const payFields = (role, amount) => (PAY[role] ? { [PAY[role].field]: leftBlank(role, amount) ? null : rupeesToPaise(amount, PAY[role].max).paise } : {});

// ---------- job orders (A-03, A-04, BR-02, BR-06) ----------
export const STITCHES = ['1/4', '1/2', '3/4'];
// sides: stitched on 4 sides or 2 sides (from the bill); design: the towel's design name or code (optional).
export const SIDES = ['4', '2'];
const blankRates = () => ({ '1/4': '', '1/2': '', '3/4': '' });
export const blankItem = () => ({ name: '', towelType: '', dimensions: '', colours: '', quantity: '', sides: '4', design: '', rates: blankRates(), customerPrices: blankRates() });
export const blankJob = (today) => ({
  billNo: '', company: '', gstin: '', received: today, receivedTime: '', receivedBy: '', deadline: '',
  items: [blankItem()],
});

// ---------- customer price (23 Dec 2026): per piece, for each stitch size of each item, without GST; admin only ----------
// Tailor rates and customer prices both go by stitch size. Letting the admin choose the basis (per item or per
// stitch size) is a separate, charged enhancement (client, 23 Dec 2026).
const MAX_PRICE = 5000;
const priceProblem = (text) => (String(text ?? '').trim() ? rupeesToPaise(text, MAX_PRICE).error ?? null : null);
// { '1/4': '2.50', … } typed → { customerPrices: { '1/4': 250 } }; sizes left empty are left out.
const priceField = (typed = {}) => {
  const set = STITCHES.filter((s) => String(typed[s] ?? '').trim());
  return set.length ? { customerPrices: Object.fromEntries(set.map((s) => [s, rupeesToPaise(typed[s], MAX_PRICE).paise])) } : {};
};
export const customerPriceOf = (item, stitch) => item?.customerPrices?.[stitch] ?? null;
export const pricesText = (item) => Object.fromEntries(STITCHES.map((s) => { const p = customerPriceOf(item, s); return [s, p == null ? '' : (p / 100).toFixed(2)]; }));
export const missingPrices = (job) => job.items.reduce((a, i) => a + STITCHES.filter((s) => customerPriceOf(i, s) == null).length, 0);
// prices: { [itemId]: { '1/4': text, … } } → errors { 'itemId.1/4': code }
export function validatePrices(prices) {
  return Object.fromEntries(Object.entries(prices).flatMap(([id, p]) => STITCHES.map((s) => [`${id}.${s}`, priceProblem(p[s])])).filter(([, bad]) => bad));
}
// Can be set or changed at any time, also on an active or finished order. The log keeps each change.
export function setCustomerPrices(store, billNo, prices, now, by) {
  const job = store.jobOrders.find((j) => j.billNo === billNo);
  if (!job || job.cancelledAt || Object.keys(validatePrices(prices)).length) throw new Error('Invalid price');
  const items = job.items.map((it) => {
    if (!(it.id in prices)) return it;
    const { customerPrices, ...rest } = it;
    return { ...rest, ...priceField(prices[it.id]) };
  });
  const changes = items.flatMap((it, i) => STITCHES.map((s) => ({ itemId: it.id, stitch: s, was: customerPriceOf(job.items[i], s), now: customerPriceOf(it, s) }))).filter((c) => c.was !== c.now);
  if (!changes.length) return store;
  return { ...store, jobOrders: store.jobOrders.map((j) => (j === job ? { ...j, items } : j)), log: logged(store, { at: now, by, action: 'customerPrice', billNo, changes }) };
}
// What the order is worth. The bill gives the pieces of an item, not how many of each stitch size, so this is
// the lowest and the highest it can come to. Null until every price is there: a part of it would mislead.
export function orderValue(job) {
  if (missingPrices(job)) return null;
  const at = (pick) => job.items.reduce((a, i) => a + i.quantity * pick(...STITCHES.map((s) => customerPriceOf(i, s))), 0);
  return { low: at(Math.min), high: at(Math.max) };
}

// Errors keyed by field: 'billNo', 'deadline', 'items.0.quantity', 'items.0.rate.1/4', 'items' …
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
  if (!draft.items.length) e.items = 'needItem';
  draft.items.forEach((it, i) => {
    if (!it.towelType.trim()) e[`items.${i}.towelType`] = 'required';
    if (!SIDES.includes(String(it.sides ?? '4'))) e[`items.${i}.sides`] = 'required';
    if ((it.design ?? '').length > 40) e[`items.${i}.design`] = 'tooLong';
    if (!it.dimensions.trim()) e[`items.${i}.dimensions`] = 'required';
    if (!splitColours(it.colours).length) e[`items.${i}.colours`] = 'required';
    // A rate for each stitch size on each item (owner's change, 22 Dec 2026).
    for (const s of STITCHES) { const r = rupeesToPaise(it.rates?.[s], 10); if (r.error) e[`items.${i}.rate.${s}`] = r.error === 'tooHigh' ? 'rateTooHigh' : r.error; }
    // What the customer pays for each piece, without GST (admin only). Optional: it may be agreed later.
    for (const s of STITCHES) { const bad = priceProblem(it.customerPrices?.[s]); if (bad) e[`items.${i}.price.${s}`] = bad; }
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
    items: draft.items.map((it, i) => ({
      id: `${bill}-${i + 1}`, name: it.name.trim() || `Item ${i + 1}`, towelType: it.towelType.trim(),
      dimensions: it.dimensions.trim(), colours: splitColours(it.colours), quantity: Number(it.quantity),
      sides: String(it.sides ?? '4'), design: (it.design ?? '').trim(),
      rates: Object.fromEntries(STITCHES.map((s) => [s, rupeesToPaise(it.rates[s], 10).paise])),
      ...priceField(it.customerPrices),
    })),
    createdAt: now, createdBy: by,
  };
  return { ...store, jobOrders: [...store.jobOrders, job], log: logged(store, { at: now, by, action: 'createJob', billNo: bill }) };
}

// Several orders can be active at once (client's decision, 20 Dec 2026; replaces BR-06's one order at a
// time). Make active adds the order to the floor; other active orders carry on. An order whose stitching
// was finished can be made active again (stitching reopened). Rates saved on entries never change (BR-02).
export function makeActive(store, billNo, now, by) {
  const job = store.jobOrders.find((j) => j.billNo === billNo);
  const bills = activeBillsOf(store);
  if (!job || bills.includes(billNo) || job.cancelledAt) throw new Error('Cannot activate');
  const reopen = !!job.stitchingEndedAt;
  return {
    ...withActive(store, [...bills, billNo]),
    jobOrders: store.jobOrders.map((j) => {
      if (j.billNo !== billNo) return j;
      if (reopen) { const { stitchingEndedAt, stitchingEndedBy, ...rest } = j; return { ...rest, reopenedAt: now, reopenedBy: by }; }
      return { ...j, activatedAt: now, activatedBy: by };
    }),
    log: logged(store, { at: now, by, action: reopen ? 'reopenStitching' : 'makeActive', billNo }),
  };
}

// Stitching on an active order is finished: it leaves the floor (tailors can no longer enter pieces on it);
// packing and dispatch carry on. Needed now that a new order no longer replaces the old one.
export function finishStitching(store, billNo, now, by) {
  const bills = activeBillsOf(store);
  if (!bills.includes(billNo)) throw new Error('Not active');
  return {
    ...withActive(store, bills.filter((b) => b !== billNo)),
    jobOrders: store.jobOrders.map((j) => (j.billNo === billNo ? { ...j, stitchingEndedAt: now, stitchingEndedBy: by } : j)),
    log: logged(store, { at: now, by, action: 'finishStitching', billNo }),
  };
}

// Made active by mistake (client's decision, 18 Dec 2026): the order goes back to the queue. With orders in
// parallel the other active orders are not affected. Pieces already entered on it stay recorded, at their rates.
export function canMoveBack(store, billNo) {
  const job = store.jobOrders.find((j) => j.billNo === billNo);
  return !!(job && activeBillsOf(store).includes(billNo) && !job.reopenedAt);
}
export function moveBackToQueue(store, billNo, now, by) {
  if (!canMoveBack(store, billNo)) throw new Error('Cannot move back');
  return {
    ...withActive(store, activeBillsOf(store).filter((b) => b !== billNo)),
    jobOrders: store.jobOrders.map((j) => {
      if (j.billNo !== billNo) return j;
      const { activatedAt, activatedBy, replaced, ...rest } = j;
      return { ...rest, activeSpells: [...(j.activeSpells ?? []), { from: activatedAt, to: now, by: activatedBy }], movedBackAt: now, movedBackBy: by };
    }),
    log: logged(store, { at: now, by, action: 'moveBack', billNo }),
  };
}

// Only an order in the queue can be cancelled. It stays in the list, marked Cancelled, so the record is kept (BR-13).
export function cancelJob(store, billNo, reason, now, by) {
  const job = store.jobOrders.find((j) => j.billNo === billNo);
  if (!job || jobStatus(job, activeBillsOf(store)) !== 'queued') throw new Error('Only queued orders can be cancelled');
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

export function jobStatus(job, activeBills, complete = false) {
  if (job.cancelledAt) return 'cancelled';
  if ((Array.isArray(activeBills) ? activeBills : [activeBills]).includes(job.billNo)) return 'active';
  if (!job.activatedAt) return 'queued';
  return complete ? 'complete' : 'stitchingDone';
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
  { const bad = pinProblem(d.pin); if (bad) e.pin = bad; } // 6 digits, not easy to guess (21 Dec 2026)
  const phone = d.phone.replace(/[\s-]/g, '').replace(/^\+?91/, '');
  if (!phone) e.phone = 'required';
  else if (!/^[6-9]\d{9}$/.test(phone)) e.phone = 'phoneFormat';
  // Helpers: daily wage. Supervisors: monthly salary. Tailors: per piece.
  { const bad = validatePay(d.role, d.salary); if (bad) e.salary = bad; }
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
    ...payFields(d.role, d.salary),
  };
  return { ...store, employees: [...(store.employees ?? []), emp], log: logged(store, { at: now, by, action: 'addEmployee', id: emp.id }) };
}

// ---------- the employee card's 9 items for a period (A-10) ----------
// Today comes from the live floor; earlier days are full sample days.
export function employeeCard(emp, floor, now, period, overlay = emptyOverlay(), jobs = SAMPLE_JOB_ORDERS) {
  const range = periodRange(now, period);
  const base = { id: emp.id, name: emp.name, role: emp.role, phone: emp.phone ?? null, sample: !!emp.sample, photo: emp.photo ?? null, designation: emp.designation ?? '', joinedOn: emp.joinedOn ?? null };
  if (emp.role !== 'tailor') {
    // Helpers and supervisors: attendance is marked by the supervisor (S-16); sample presence here.
    // Present days from attendance: marked by the supervisor or owner (S-16), corrections included.
    const present = range.days
      .filter((d) => attendanceDay(d, { now, floor: [], corrections: overlay.attendance ?? {}, staffShifts: overlay.staffShifts ?? {}, register: overlay.register ?? {} }).find((r) => r.id === emp.id)?.present).length;
    // Helpers earn their daily wage for each present day in the period; supervisors have a monthly salary.
    const pay = payOf(emp);
    const wageEarnedPaise = pay?.per === 'day' && pay.paise ? present * pay.paise : null;
    return { ...base, presentDays: present, pay, salaryPaise: emp.salaryPaise ?? null, wageEarnedPaise, perDay: [], submitted: 0, approved: 0, returned: 0, earningsPaise: 0, machines: [], repairs: [] };
  }
  // Factory build: a real tailor who happens to be T01 is not the sample T01.
  const rosterT = USES_SERVER ? undefined : ROSTER.find((r) => r.id === emp.id);
  const today = floor.find((t) => t.id === emp.id);
  // Factory build: an earlier day is what the server recorded for it.
  const recorded = (at) => {
    const key = dateKey(at);
    const lines = serverPieces[key]?.[emp.id];
    return lines || serverDays[key]?.[emp.id] ? { present: true, slots: [{ lines: lines ?? [] }] } : null;
  };
  const perDay = [];
  for (let n = range.endAgo; n <= range.startAgo; n++) {
    const at = atHour(now, 0) - n * DAY_MS;
    const day = n === 0 ? today : USES_SERVER ? recorded(at) : rosterT ? pastSampleDay(rosterT, at, jobsOnDay(n, jobs)) : null;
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
    .filter((r) => r.at >= range.from);
  return { ...base, presentDays: perDay.length, perDay, submitted: sum('submitted'), approved: sum('approved'), returned: sum('returned'),
    earningsPaise: sum('earningsPaise'), salaryPaise: null, machines, repairs };
}

// ---------- cost for a period (A-01; owner's changes 22 Dec 2026) ----------
// The full cost of a piece: tailor wages (approved pieces × the rate saved on each entry), helper wages
// (present days × daily wage), supervisor salaries, materials (thread, needles, oil and other store items),
// machine parts, mechanic's labour, and the factory's expenses (EB, rent, tea, fuel …).
// - A monthly salary is spread evenly over the days of its month.
// - An expense is spread evenly over the days it covers, so an EB bill for two months adds a little each day.
export function costSummary(floor, now, overlay = emptyOverlay(), prices, period = 'today', store = {}, jobs = SAMPLE_JOB_ORDERS) {
  const range = periodRange(now, period);
  let submitted = 0; let approved = 0; let returned = 0; let wagesPaise = 0; let helperPaise = 0; let salary = 0;
  const items = new Map(); // approved pieces of each item and stitch size, for the calculator
  const staff = people(store);
  for (const d of range.days) {
    const n = daysBetween(d, now);
    const team = n === 0 ? floor : USES_SERVER ? serverDay(d) : ROSTER.map((t) => pastSampleDay(t, d, jobsOnDay(n, jobs)));
    for (const t of team) for (const s of t.slots) for (const l of s.lines) {
      submitted += Number(l.qty); approved += l.approved ?? 0; returned += l.returned ?? 0;
      wagesPaise += (l.approved ?? 0) * l.ratePaise;
      if (l.approved) {
        const billNo = lineBill(l, jobs); const k = `${billNo}|${l.itemId}|${l.stitch}`;
        items.set(k, { billNo, itemId: l.itemId, stitch: l.stitch, approved: (items.get(k)?.approved ?? 0) + l.approved });
      }
    }
    const att = attendanceDay(d, { now, floor: [], corrections: overlay.attendance ?? {}, staffShifts: overlay.staffShifts ?? {}, register: overlay.register ?? {}, store });
    for (const r of att) if (r.role === 'helper' && r.present) helperPaise += staff.find((p) => p.id === r.id)?.dailyWagePaise ?? 0;
    const dt = new Date(d); const inMonth = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
    for (const p of staff) {
      if (p.role !== 'supervisor' || !p.active || !p.salaryPaise) continue;
      if (p.joinedOn && new Date(`${p.joinedOn}T00:00`).getTime() > d) continue;
      salary += p.salaryPaise / inMonth;
    }
  }
  const rows = machineTable(floor, now, period, overlay, prices);
  // Store items issued without naming a machine still cost money.
  const loose = issuedIn(overlay, range).filter((o) => !rows.some((r) => r.machine === o.machine)).reduce((a, o) => a + o.costPaise, 0);
  const materialPaise = rows.reduce((a, r) => a + r.materialPaise, 0) + loose;
  const servicePaise = rows.reduce((a, r) => a + r.servicePaise, 0);
  const salaryPaise = Math.round(salary);
  const list = expensesOf(store, now);
  const byExpense = expenseShare(list, range);
  const expensePaise = byExpense.reduce((a, x) => a + x.paise, 0);
  const totalPaise = wagesPaise + helperPaise + salaryPaise + materialPaise + servicePaise + expensePaise;
  return {
    submitted, approved, returned, wagesPaise, helperPaise, salaryPaise, materialPaise, servicePaise, expensePaise, byExpense,
    byItem: [...items.values()].sort((a, b) => a.billNo.localeCompare(b.billNo) || a.itemId.localeCompare(b.itemId) || a.stitch.localeCompare(b.stitch)),
    gaps: expenseGaps(list, range), totalPaise, perPiecePaise: approved ? Math.round(totalPaise / approved) : null,
  };
}

// Admin's view of an earlier day on the floor (A-02, full history): read-only.
// `jobs` = the orders active that day.
// `now` keeps a night shift that is still running from showing hours that have not happened yet.
export const floorOnDay = (dayStart, jobs, now = dayStart + 36 * HOUR_MS) => (USES_SERVER ? serverDay(dayStart) : buildFloor(now, pastDayOverlay(dayStart), null, jobs, dayStart));

// A queued order can still be corrected (nothing has been stitched on it yet).
// The bill number stays the same once saved; item ids are rebuilt from it.
export function jobToDraft(job) {
  return {
    billNo: job.billNo, company: job.company, gstin: job.gstin ?? '', received: job.received, receivedTime: job.receivedTime ?? '',
    receivedBy: job.receivedBy, deadline: job.deadline,
    items: job.items.map((i) => ({ name: i.name, towelType: i.towelType, dimensions: i.dimensions, colours: i.colours.join(', '), quantity: String(i.quantity), sides: i.sides ?? '4', design: i.design ?? '',
      rates: { ...blankRates(), ...Object.fromEntries(itemRates(job, i).map((r) => [r.stitch, (r.ratePaise / 100).toFixed(2)])) }, customerPrices: pricesText(i) })),
  };
}
export function updateQueuedJob(store, billNo, draft, now, by) {
  const old = store.jobOrders.find((j) => j.billNo === billNo);
  if (!old || jobStatus(old, activeBillsOf(store)) !== 'queued') throw new Error('Only queued orders can be edited');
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
