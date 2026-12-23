import { describe, it, expect } from 'vitest';
import { blankCalc, calculate, fillFrom, toPaise } from './calc.js';
import { costSummary, emptyStore, setCustomerPrices, orderValue, missingPrices, validatePrices, jobToDraft } from './rules.js';
import { adminData, withoutPrices } from '../shared/adminData.js';
import { buildFloor, emptyOverlay } from '../supervisor/floor.js';

const typed = (over = {}) => ({
  ...blankCalc(), rows: [{ id: 'a', label: '', pieces: '1000', price: '3' }, { id: 'b', label: '', pieces: '500', price: '2' }],
  costs: { wages: { text: '0.80' }, materialCost: { text: '0.20' }, helperWages: { text: '400' }, supSalary: { text: '500' }, serviceCost: { text: '' }, expensesCost: { text: '100' } }, ...over,
});

describe('calculator', () => {
  it('worked by hand: 1,500 pieces, ₹1 a piece plus ₹1,000 = ₹2,500; sold for ₹4,000', () => {
    const r = calculate(typed());
    expect(r).toMatchObject({ pieces: 1500, revenuePaise: 400000 });
    expect(r.costPaise).toBeCloseTo(250000, 6);
    expect(r.costPerPiece).toBeCloseTo(166.667, 2);
    expect(r.netPaise).toBeCloseTo(150000, 6);
    expect(r.netPct).toBeCloseTo(37.5, 6);
    // average price ₹2.6667, so each piece leaves ₹1.6667 towards the ₹1,000: 600 pieces
    expect(r.breakEven).toBe(600);
  });
  it('gives the cost but no net revenue until every row has a price', () => {
    const r = calculate(typed({ rows: [{ id: 'a', pieces: '1000', price: '3' }, { id: 'b', pieces: '500', price: '' }] }));
    expect(r.unpriced).toBe(1);
    expect(r.costPerPiece).toBeGreaterThan(0);
    expect(r.netPaise).toBeUndefined();
    expect(calculate(blankCalc())).toEqual({ errors: {}, pieces: 0 });
  });
  it('shows a loss, and says when the price can never cover the cost of a piece', () => {
    const r = calculate(typed({ rows: [{ id: 'a', pieces: '1000', price: '0.90' }] }));
    expect(r.netPaise).toBeCloseTo(-110000, 6);
    expect(r.breakEven).toBeNull();
  });
  it('extra costs, a target share of the price, and wrong entries', () => {
    const r = calculate(typed({ extras: [{ id: 'x', per: 'piece', text: '0.10' }, { id: 'y', per: 'total', text: '350' }], target: '20' }));
    expect(r.costPaise).toBeCloseTo(300000, 6);
    expect(r.targetPrice).toBeCloseTo(250, 6); // ₹2.00 cost, 20% of ₹2.50 is ₹0.50
    expect(calculate(typed({ target: '100' })).errors).toEqual({ target: true });
    expect(toPaise('1.2.3')).toBeNaN();
  });
  it('filled from the app it gives exactly the dashboard cost, with every price left empty', () => {
    const now = new Date(2026, 11, 18, 15, 30).getTime();
    const s = costSummary(buildFloor(now, emptyOverlay(), null), now, emptyOverlay(), undefined, 'd7', emptyStore());
    const d = fillFrom(s, { source: null, labelOf: (x) => x.itemId });
    expect(s.byItem.reduce((a, x) => a + x.approved, 0)).toBe(s.approved);
    expect(d.rows.every((r) => r.price === '')).toBe(true);
    const r = calculate(d);
    expect(r.costPaise).toBeCloseTo(s.totalPaise, 4);
    expect(Math.round(r.costPerPiece)).toBe(s.perPiecePaise);
    expect(r.netPaise).toBeUndefined();
  });
});

describe('customer price on the job order, by stitch size', () => {
  const set = (p, st = emptyStore()) => setCustomerPrices(st, '2481', p, 1, 'A01');
  const job = (st) => st.jobOrders.find((j) => j.billNo === '2481');
  const p = (a, b, c) => ({ '1/4': a, '1/2': b, '3/4': c });
  const all = { i1: p('2', '2.50', '3'), i2: p('1.50', '2', '2.50'), i3: p('1', '1.25', '1.50') };
  it('can be set on an active order, is logged, and leaves tailor rates alone', () => {
    const s = set(all);
    expect(job(s).items[0].customerPrices).toEqual({ '1/4': 200, '1/2': 250, '3/4': 300 });
    expect(job(s).items.map((i) => i.rates)).toEqual(job(emptyStore()).items.map((i) => i.rates));
    expect(orderValue(job(s))).toEqual({ low: 12000 * 200 + 6000 * 150 + 9000 * 100, high: 12000 * 300 + 6000 * 250 + 9000 * 150 });
    const t = set({ i1: p('2', '2.75', '3') }, s);
    expect(t.log.at(-1)).toMatchObject({ action: 'customerPrice', billNo: '2481', by: 'A01', changes: [{ itemId: 'i1', stitch: '1/2', was: 250, now: 275 }] });
    expect(set({ i1: p('2', '2.75', '3') }, t)).toBe(t); // nothing changed, nothing logged
    expect(jobToDraft(job(t)).items[0].customerPrices).toEqual({ '1/4': '2.00', '1/2': '2.75', '3/4': '3.00' });
  });
  it('is optional, so there is no order value until every price is there; bad amounts are refused', () => {
    const s = set({ i1: p('2', '', '3') });
    expect(missingPrices(job(s))).toBe(7);
    expect(orderValue(job(s))).toBeNull();
    expect(validatePrices({ a: p('0', '1.234', '') })).toEqual({ 'a.1/4': 'positiveAmount', 'a.1/2': 'twoDecimals' });
    expect(() => set({ i1: p('0', '', '') })).toThrow();
  });
  it('never reaches the supervisor and tailor screens', () => {
    const s = set(all);
    expect(JSON.stringify(adminData(s))).toContain('customerPrices');
    expect(JSON.stringify(withoutPrices(adminData(s)))).not.toContain('customerPrice');
  });
});
