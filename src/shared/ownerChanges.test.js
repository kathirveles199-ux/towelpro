// The owner's changes of 22 Dec 2026.
import { describe, it, expect } from 'vitest';
import { periodRange, validateRange } from './period.js';
import { addExpense, cancelExpense, expenseShare, expenseGaps, expensesOf, validateExpense } from './expenses.js';
import { markRegister, roleCounts } from './register.js';
import { attendanceDay, dateKey } from './attendance.js';
import { stockItems, stockSummary, addStockItem, removeStockItem, setPriceBy, addReceipt, addIssue, stockPrices, validateStockItem, oilLeft, oilTopupMl, setOilTopup } from './stock.js';
import { approversOf } from './approver.js';
import { summaryData } from './orderSummary.js';
import { costSummary, emptyStore } from '../admin/rules.js';
import { buildFloor, emptyOverlay } from '../supervisor/floor.js';
import { teamHistory, consumableLogs, addConsumable, machineTable, handoverFlow, emptyHandover, validateCounting, countingOk, recordCounting, recordDispatch, JOB_ORDERS, validateAmount } from '../supervisor/stage2.js';

const NOW = new Date(2026, 11, 18, 15, 30).getTime();
const D = (d, m = 11) => new Date(2026, m, d).getTime();
const floor = buildFloor(NOW, emptyOverlay(), null);
const ov = emptyOverlay();

describe('custom date range', () => {
  it('includes both days, never runs past now, and is checked', () => {
    const r = periodRange(NOW, { from: '2026-12-10', to: '2026-12-12' });
    expect(r.days).toEqual([D(12), D(11), D(10)]);
    expect([r.startAgo, r.endAgo]).toEqual([8, 6]);
    expect(periodRange(NOW, 'd7').days).toHaveLength(7);
    expect(periodRange(NOW, 'today').to).toBe(NOW);
    expect(validateRange({ from: '2026-12-12', to: '2026-12-10' }, NOW)).toBe('rangeOrder');
    expect(validateRange({ from: '2026-12-12', to: '2026-12-19' }, NOW)).toBe('futureDate');
    expect(validateRange({ from: '2026-08-01', to: '2026-12-10' }, NOW)).toBe('rangeLong');
  });
  it('gives the same team figures as the same days in a longer period', () => {
    const custom = teamHistory(floor, NOW, { period: { from: '2026-12-15', to: '2026-12-16' } }).find((r) => r.tailorId === 'T07');
    const week = teamHistory(floor, NOW, { period: 'd7' }).find((r) => r.tailorId === 'T07');
    expect(custom.days).toBe(2);
    expect(custom.approved).toBe(week.perDay.filter((d) => [2, 3].includes(d.daysAgo)).reduce((a, d) => a + d.approved, 0));
  });
});

describe('expenses in the cost of a piece', () => {
  const eb = { type: 'EB bill', amount: '6100', from: '2026-10-01', to: '2026-11-30' }; // 61 days
  it('spreads a two-month EB bill evenly over the days it covers', () => {
    const list = addExpense({}, eb, NOW, 'A01').expenses;
    expect(expenseShare(list, periodRange(NOW, { from: '2026-11-20', to: '2026-11-29' }))).toEqual([{ type: 'EB bill', paise: 100000 }]); // 10 days × ₹100
    expect(expenseShare(list, periodRange(NOW, 'today'))).toEqual([]);
  });
  it('says when a regular bill has not come yet for some days', () => {
    const list = addExpense({}, eb, NOW, 'A01').expenses;
    expect(expenseGaps(list, periodRange(NOW, { from: '2026-11-29', to: '2026-12-02' }))).toEqual([{ type: 'EB bill', days: 2 }]);
  });
  it('is checked, and a cancelled one stays in the record without costing', () => {
    expect(validateExpense({ type: 'Nope', amount: '0', from: '2026-12-02', to: '2026-12-01' }, {})).toEqual({ type: 'required', amount: 'positiveAmount', to: 'rangeOrder' });
    const s = cancelExpense(addExpense({}, eb, NOW, 'A01'), `EX-${NOW}`, NOW, 'A01');
    const e = expensesOf(s, NOW).find((x) => x.id === `EX-${NOW}`);
    expect(e.cancelled).toEqual({ at: NOW, by: 'A01' });
    expect(expenseShare([e], periodRange(NOW, { from: '2026-11-20', to: '2026-11-29' }))).toEqual([]);
  });
  it('the full cost has helper wages by day present and salaries spread over the month', () => {
    const one = { from: '2026-12-15', to: '2026-12-15' };
    const c = costSummary(floor, NOW, ov, undefined, one, emptyStore());
    const rows = attendanceDay(D(15), { now: NOW, floor: [] }).filter((r) => r.role === 'helper' && r.present);
    const wage = { H01: 50000, H02: 48000, H03: 50000, H04: 46000 };
    expect(c.helperPaise).toBe(rows.reduce((a, r) => a + wage[r.id], 0));
    expect(c.salaryPaise).toBe(Math.round((2200000 + 2000000) / 31));
    expect(c.approved).toBeGreaterThan(0);
    const two = costSummary(floor, NOW, ov, undefined, { from: '2026-12-14', to: '2026-12-15' }, emptyStore());
    const other = costSummary(floor, NOW, ov, undefined, { from: '2026-12-14', to: '2026-12-14' }, emptyStore());
    expect(two.approved).toBe(c.approved + other.approved);
    expect(two.wagesPaise).toBe(c.wagesPaise + other.wagesPaise);
  });
});

describe('manual attendance beside Start', () => {
  const key = dateKey(NOW);
  const day = (register, extra = {}) => attendanceDay(NOW, { now: NOW, floor, register, ...extra });
  it('a mark makes a helper present; for a tailor it only flags a difference', () => {
    let reg = markRegister({}, key, 'H01', true, NOW, 'S01');
    reg = markRegister(reg, key, 'T03', false, NOW, 'S01');
    reg = markRegister(reg, key, 'T04', true, NOW, 'S01');
    const rows = day(reg);
    const of = (id) => rows.find((r) => r.id === id);
    expect(of('H01')).toMatchObject({ present: true, unmarked: false, overtimeMs: 0 });
    expect(of('T03')).toMatchObject({ present: true, mismatch: 'markedAbsent' });
    expect(of('T04').mismatch).toBeNull();
    expect(roleCounts(rows)).toEqual({ T: 20, S: 0, H: 1 });
  });
  it('someone marked present who never pressed Start is flagged; correcting the record clears it', () => {
    const reg = markRegister({}, key, 'S02', true, NOW, 'S01');
    expect(day(reg).find((r) => r.id === 'S02').mismatch).toBe('noStart');
    const corrections = { [key]: { S02: { present: true, in: '09:00', out: null, by: 'A01', at: NOW } } };
    expect(day(reg, { corrections }).find((r) => r.id === 'S02').mismatch).toBeNull();
  });
  it('keeps earlier marks, and nobody marks themselves', () => {
    const reg = markRegister(markRegister({}, key, 'T01', true, NOW, 'S01'), key, 'T01', false, NOW + 1, 'A01');
    expect(reg[key].T01).toMatchObject({ present: false, by: 'A01', history: [{ present: true, by: 'S01' }] });
    expect(() => markRegister({}, key, 'S01', true, NOW, 'S01')).toThrow();
  });
});

describe('stock items the owner sets up', () => {
  it('adds an item priced by the dozen; the price of one is worked out from the dozen', () => {
    expect(validateStockItem({ name: 'bobbin', measure: 'count', priceBy: 12, min: '' }, {}).name).toBe('alreadyListed');
    expect(validateStockItem({ name: 'Glue', measure: 'weight', priceBy: 12 }, {}).priceBy).toBe('required');
    let s = addStockItem({}, { name: 'Label', measure: 'count', priceBy: 12, min: '24' }, NOW, 'A01');
    const { key } = s.settings.stockCustom[0];
    s = addReceipt(s, { item: key, qty: '36', unitPrice: '100', date: '2026-12-18' }, stockItems(s), NOW, 'A01');
    const row = () => stockSummary(s, o, floor, NOW + 5).find((r) => r.key === key);
    let o = ov;
    expect(row()).toMatchObject({ balance: 36, min: 24, low: false, valuePaise: 30000 });
    o = addIssue(ov, { item: key, qty: '12', machine: 'M03' }, s, floor, NOW, 'S01');
    expect(o.stockOuts[0]).toMatchObject({ qty: 12, machine: 'M03', costPaise: 10000 });
    expect(row()).toMatchObject({ balance: 24, low: true });
    expect(() => addIssue(o, { item: key, qty: '25' }, s, floor, NOW + 5, 'S01')).toThrow();
    const cost = (x) => machineTable(floor, NOW, 'today', x, stockPrices(s, x, NOW)).find((r) => r.machine === 'M03');
    expect(cost(o).materialPaise - cost(ov).materialPaise).toBe(10000);
    expect(cost(o).costByKind.other).toBe(10000);
    s = removeStockItem(s, key, NOW, 'A01');
    expect(stockItems(s).some((i) => i.key === key)).toBe(false);
  });
  it('top-ups in ml lower the litres left; finishing the bottle does not take them off twice', () => {
    const start = oilLeft({}, ov, floor, NOW - 1);
    const o1 = addConsumable(ov, 'M05', 'oil', '30', NOW, 'S01');
    expect(oilLeft({}, o1, floor, NOW).leftMl).toBe(start.leftMl - 30);
    const o2 = addIssue(o1, { item: 'oil_half', qty: '1', machine: '' }, {}, floor, NOW + 1, 'S01');
    const bottles = 6 * 500 + 2 * 1000; // SAMPLE receipts
    expect(oilLeft({}, o2, floor, NOW + 2)).toEqual({ leftMl: bottles - 500, openMl: 0 });
    expect(oilTopupMl(setOilTopup({}, '25', NOW, 'A01'))).toBe(25);
    expect(oilTopupMl(setOilTopup({}, '', NOW, 'A01'))).toBe(null);
    expect(() => setOilTopup({}, '1001', NOW, 'A01')).toThrow();
  });

  it('names who approved, with their designation, or their role without one', () => {
    const tr = (k) => k;
    const lines = [{ approved: 5, approvedBy: 'S01' }, { approved: 3, approvedBy: 'S01' }, { approved: null }];
    expect(approversOf(tr, lines)).toBe('Selvam, Floor supervisor');
    expect(approversOf(tr, [{ approved: 1, approvedBy: { id: 'A01', name: 'Owner', designation: null, role: 'admin' } }])).toBe('Owner, r_admin');
    expect(approversOf(tr, [{ approved: 1, approvedBy: null }])).toBe('');
  });

  it('a finished oil bottle leaves the stock and is that machine\'s oil cost; a top-up changes neither', () => {
    const left = (x) => stockSummary({}, x, floor, NOW).find((r) => r.key === 'oil_half').balance;
    const top = addConsumable(ov, 'M05', 'oil', '1', NOW, 'S01');
    expect(left(top)).toBe(left(ov));
    const o = addIssue(ov, { item: 'oil_half', qty: '1', machine: 'M05' }, {}, floor, NOW, 'S01');
    expect(left(o)).toBe(left(ov) - 1);
    expect(machineTable(floor, NOW, 'today', o, stockPrices({}, o, NOW)).find((r) => r.machine === 'M05').costByKind.oil).toBe(9000);
    expect(stockItems(setPriceBy({}, 'oil_half', 12, NOW, 'A01')).find((i) => i.key === 'oil_half').priceBy).toBe(12);
    expect(() => setPriceBy({}, 'bobbin', 12, NOW, 'A01')).toThrow();
  });
  it('needle thread has two stocks, kg and metres; each entry reduces its own', () => {
    let s = {};
    let o = ov;
    const row = (key) => stockSummary(s, o, floor, NOW + 5).find((r) => r.key === key);
    const kg = row('thread').balance;
    expect(row('thread_m')).toMatchObject({ unit: 'm', tracked: false });
    s = addReceipt(s, { item: 'thread_m', qty: '10000', unitPrice: '0.02', date: '2026-12-18' }, stockItems(s), NOW, 'A01');
    o = addConsumable(ov, 'M02', 'thread', '500', NOW + 1, 'S01', 'm');
    expect(row('thread_m')).toMatchObject({ balance: 9500, received: 10000 });
    expect(row('thread').balance).toBe(kg);
    const prices = stockPrices(s, o, NOW + 5)(NOW + 5);
    expect([prices.thread, prices['thread@m']]).toEqual([32000, 2]);
    const logs = consumableLogs('M02', NOW + 5, 'today', o, floor);
    expect(logs.find((l) => l.unit === 'm').amount).toBe(500);
    expect(validateAmount('thread', '12.5', 'm')).toBe('wholeNumber');
    expect(validateAmount('bobbin', '0.25')).toBeNull();
  });
});

describe('counting in one step, delivery and the order summary', () => {
  const job = JOB_ORDERS[0];
  const flow = handoverFlow(job, floor, NOW, emptyHandover());
  it('saves the arrival count and ready pieces together; either can be left empty', () => {
    expect(countingOk(validateCounting({ ready: { i1: String(flow.items[0].canMarkReady + 1) }, checkedBy: 'Ravi' }, flow))).toBe(false);
    expect(validateCounting({ checkedBy: '' }, flow)).toMatchObject({ _: 'enterSomePieces', checkedBy: 'enterCheckedBy' });
    const h = recordCounting(emptyHandover(), flow, { counts: { i1: '11990' }, ready: { i1: '100' }, checkedBy: 'Ravi' }, NOW, 'S01');
    const i1 = handoverFlow(job, floor, NOW, h).items[0];
    expect(i1).toMatchObject({ received: 11990, ready: flow.items[0].ready + 100 });
    expect(h.ready[0]).toMatchObject({ by: 'S01', checkedBy: 'Ravi' });
    const only = recordCounting(emptyHandover(), flow, { counts: {}, ready: { i2: '5' }, checkedBy: 'Ravi' }, NOW, 'S01');
    expect(only.counts).toBeUndefined();
  });
  it('the summary has the pieces and deliveries, and no price or rate anywhere', () => {
    const h = recordDispatch(emptyHandover(), flow, { date: '2026-12-18', sentBy: 'S01', receivedBy: 'Kumar', phone: '9876543210', items: { i1: '50' } }, NOW, 'S01');
    const d = summaryData(handoverFlow(job, floor, NOW, h));
    expect(d.items[0]).toMatchObject({ towelType: 'Bath towel', ordered: 12000 });
    expect(d.deliveries.at(-1)).toMatchObject({ pieces: 50, sentBy: 'S01', receivedBy: 'Kumar', phone: '9876543210' });
    expect(JSON.stringify(d)).not.toMatch(/rate|paise|price|₹/i);
  });
});
