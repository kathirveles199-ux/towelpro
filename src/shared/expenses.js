// Factory expenses that are part of the cost of a piece (owner's change, 22 Dec 2026): EB bill, rent, tea, fuel.
// Each entry has the days it covers; its amount is spread evenly over those days. An EB bill comes every two
// months, so it is entered once with its two months and each day carries its share.
// The kinds of expense are a list in Settings. An entry is never deleted: it is cancelled and stays in the record.
import { USES_SERVER } from './api.js';
import { lists } from './settings.js';
import { addDays, daysBetween, dayISO, fromISO } from './period.js';

// SAMPLE amounts only, placed around today so the demo always has something to show.
export function sampleExpenses(now) {
  const d = new Date(now); const y = d.getFullYear(); const m = d.getMonth();
  const day = (mm, dd) => dayISO(new Date(y, mm, dd).getTime());
  const e = (id, type, amountPaise, from, to, note = '') => ({ id, type, amountPaise, from, to, note, by: 'A01', at: fromISO(from), sample: true });
  return [
    e('EX-S1', 'EB bill', 2440000, day(m - 2, 1), day(m, 0), 'Sample'),
    e('EX-S2', 'Rent', 1550000, day(m - 1, 1), day(m, 0), 'Sample'),
    e('EX-S3', 'Rent', 1550000, day(m, 1), day(m + 1, 0), 'Sample'),
    e('EX-S4', 'Tea', 900000, day(m - 1, 1), day(m, 0), 'Sample'),
    e('EX-S5', 'Tea', 930000, day(m, 1), day(m + 1, 0), 'Sample'),
    e('EX-S6', 'Fuel', 120000, dayISO(addDays(now, -3)), dayISO(addDays(now, 3)), 'Sample'),
  ];
}
export const expensesOf = (store, now) => {
  const cancelled = store?.expensesCancelled ?? {};
  // The factory build shows only what was entered.
  return [...(USES_SERVER ? [] : sampleExpenses(now)), ...(store?.expenses ?? [])].map((e) => (cancelled[e.id] ? { ...e, cancelled: cancelled[e.id] } : e));
};
export const coverDays = (e) => daysBetween(fromISO(e.from), fromISO(e.to)) + 1;

export function validateExpense(f, store) {
  const e = {};
  if (!f.type || !lists(store).expenses.includes(f.type)) e.type = 'required';
  const a = String(f.amount ?? '').trim();
  if (!a) e.amount = 'required';
  else if (!/^\d+(\.\d{1,2})?$/.test(a) || Number(a) <= 0) e.amount = 'positiveAmount';
  else if (Number(a) > 1000000) e.amount = 'tooHigh';
  if (!f.from) e.from = 'required';
  if (!f.to) e.to = 'required';
  else if (f.from && f.to < f.from) e.to = 'rangeOrder';
  else if (f.from && coverDays(f) > 366) e.to = 'coverLong';
  if ((f.note ?? '').length > 80) e.note = 'tooLong';
  return e;
}
const logged = (store, entry) => [...(store.log ?? []), entry];
export function addExpense(store, f, now, by) {
  if (Object.keys(validateExpense(f, store)).length) throw new Error('Invalid expense');
  const rec = { id: `EX-${now}`, type: f.type, amountPaise: Math.round(Number(f.amount) * 100), from: f.from, to: f.to, note: (f.note ?? '').trim(), at: now, by };
  return { ...store, expenses: [...(store.expenses ?? []), rec], log: logged(store, { at: now, by, action: 'addExpense', id: rec.id, type: rec.type, amountPaise: rec.amountPaise }) };
}
export function cancelExpense(store, id, now, by) {
  if (!expensesOf(store, now).some((e) => e.id === id && !e.cancelled)) throw new Error('No such expense');
  return { ...store, expensesCancelled: { ...(store.expensesCancelled ?? {}), [id]: { at: now, by } }, log: logged(store, { at: now, by, action: 'cancelExpense', id }) };
}

// Days of an entry inside a range ({ from, last } = first and last day start).
const overlapDays = (e, range) => {
  const a = Math.max(fromISO(e.from), range.from); const b = Math.min(fromISO(e.to), range.last);
  return b < a ? 0 : daysBetween(a, b) + 1;
};
// Each kind's share of the range: [{ type, paise }], biggest first.
export function expenseShare(list, range) {
  const by = new Map();
  for (const e of list) {
    if (e.cancelled) continue;
    const n = overlapDays(e, range);
    if (n) by.set(e.type, (by.get(e.type) ?? 0) + (e.amountPaise * n) / coverDays(e));
  }
  return [...by].map(([type, p]) => ({ type, paise: Math.round(p) })).sort((a, b) => b.paise - a.paise);
}
// Regular bills (an entry covering 4 weeks or more) with days in the range that no entry covers yet, e.g.
// the EB bill for this month has not come. The cost shown is then too low, so the screen says so.
export function expenseGaps(list, range) {
  const live = list.filter((e) => !e.cancelled);
  const first = (type) => Math.min(...live.filter((e) => e.type === type).map((e) => fromISO(e.from)));
  return [...new Set(live.filter((e) => coverDays(e) >= 28).map((e) => e.type))].map((type) => {
    const mine = live.filter((e) => e.type === type);
    let days = 0;
    for (let d = Math.max(range.from, first(type)); d <= range.last; d = addDays(d, 1)) {
      if (!mine.some((e) => fromISO(e.from) <= d && fromISO(e.to) >= d)) days += 1;
    }
    return { type, days };
  }).filter((g) => g.days > 0);
}
