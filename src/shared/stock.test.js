import { describe, it, expect } from 'vitest';
import { validatePartLine, addPartChanges, partsFor, linesTotalPaise, DEFAULT_PARTS } from './parts.js';
import { splitDozens, stockItems, stockSummary, validateReceipt, addReceipt, setMinLevel, partKey, lastPrice, stockPrices, partStock, stockShortfall, addStockIn, receipts, setItemCode, validateItemCode } from './stock.js';
import { machineTable, addConsumable, materialPaise, handoverFlow, validateCount, recordCount, validateDamage, recordDamage, emptyHandover, withStatus } from '../supervisor/stage2.js';
import { buildFloor, emptyOverlay, fixAlert } from '../supervisor/floor.js';
import { SAMPLE_JOB_ORDERS } from './adminData.js';

const NOW = new Date('2026-12-18T15:30:00').getTime();
const floor = buildFloor(NOW, emptyOverlay(), null);

describe('machine parts', () => {
  it('has the owner\'s 18 parts and checks each line', () => {
    expect(DEFAULT_PARTS).toHaveLength(18);
    expect(validatePartLine({ part: 'Bobbin case', qty: '1', cost: '150' }, DEFAULT_PARTS)).toEqual({});
    expect(validatePartLine({ part: 'Wheel', qty: '0', cost: '1.555' }, DEFAULT_PARTS)).toEqual({ part: 'unknownPart', qty: 'wholeNumber', cost: 'twoDecimals' });
    expect(linesTotalPaise([{ cost: '150' }, { cost: '40.50' }])).toBe(19050);
  });
  it('routine parts add to the machine\'s service cost; repair parts are part of the repair cost', () => {
    const before = machineTable(floor, NOW, 'today', emptyOverlay()).find((r) => r.machine === 'M06');
    const ov = { ...emptyOverlay(), partChanges: addPartChanges([], 'M06', [{ part: 'Drive belt', qty: '1', cost: '180' }], 'maintenance', NOW, 'S01') };
    const after = machineTable(floor, NOW, 'today', ov).find((r) => r.machine === 'M06');
    expect(after.servicePaise - before.servicePaise).toBe(18000);
    expect(after.parts[0]).toMatchObject({ part: 'Drive belt', kind: 'maintenance', by: 'S01' });
    // A repair: parts fitted while fixing are inside the repair's cost, not counted twice.
    const alert = floor.flatMap((t) => t.alerts).find((a) => a.kind === 'repair' && a.machine === 'M04');
    const fixed = { ...fixAlert(emptyOverlay(), alert.id, NOW, 'A01', { costPaise: 25000 }), partChanges: addPartChanges([], 'M04', [{ part: 'Feed dogs', qty: '1', cost: '200' }], 'repair', NOW, 'A01', { alertId: alert.id }) };
    const m4 = machineTable(floor, NOW, 'today', fixed).find((r) => r.machine === 'M04');
    expect(m4.servicePaise).toBe(25000);
    expect(partsFor('M04', NOW, 'today', fixed)[0]).toMatchObject({ kind: 'repair', alertId: alert.id });
  });
});

describe('stock', () => {
  const store = {};
  it('balance = received − used since the first receipt; low when at or under the minimum', () => {
    const rows = stockSummary(store, emptyOverlay(), floor, NOW);
    const thread = rows.find((r) => r.key === 'thread');
    expect(thread.received).toBe(50);
    expect(thread.used).toBeGreaterThan(0);
    expect(thread.balance).toBeCloseTo(50 - thread.used, 2);
    const bobbin = rows.find((r) => r.key === partKey('Bobbin'));
    expect(bobbin.used).toBe(2); // the sample bobbins fitted on M08 yesterday
    expect(rows.find((r) => r.key === partKey('Oil filter')).tracked).toBe(false);
  });
  it('a receipt is checked, adds to the balance and sets the suggested price', () => {
    const items = stockItems(store);
    expect(validateReceipt({ item: 'thread', qty: '2.555', unitPrice: '0', date: '2026-12-19' }, items, NOW))
      .toEqual({ qty: 'twoDecimals', unitPrice: 'positiveAmount', date: 'futureDate' });
    expect(validateReceipt({ item: 'needle', qty: '1.5', unitPrice: '8', date: '2026-12-18' }, items, NOW)).toEqual({ qty: 'wholeNumber' });
    const s = addReceipt(store, { item: partKey('Oil filter'), qty: '5', unitPrice: '95', supplier: 'Sri Traders', billNo: 'B-77', date: '2026-12-18' }, items, NOW, 'A01');
    const row = stockSummary(s, emptyOverlay(), floor, NOW).find((r) => r.key === partKey('Oil filter'));
    expect(row).toMatchObject({ tracked: true, received: 5, balance: 5 });
    expect(lastPrice(s, NOW, partKey('Oil filter'))).toBe(9500);
    const ov = { ...emptyOverlay(), partChanges: addPartChanges([], 'M02', [{ part: 'Oil filter', qty: '2', cost: '190' }], 'maintenance', NOW + 1000, 'S01') };
    const after = stockSummary(s, ov, floor, NOW + 2000).find((r) => r.key === partKey('Oil filter'));
    expect(after.balance).toBe(3);
    const m = setMinLevel(s, partKey('Oil filter'), '3', NOW, 'A01');
    expect(stockSummary(m, ov, floor, NOW + 2000).find((r) => r.key === partKey('Oil filter')).low).toBe(true);
  });
});

describe('arrival count and damaged pieces', () => {
  const job = withStatus(SAMPLE_JOB_ORDERS, '2481').find((j) => j.billNo === '2481');
  it('a short count lowers what the order is worked against', () => {
    const flow = handoverFlow(job, floor, NOW, emptyHandover());
    expect(validateCount({}, flow, '')).toMatchObject({ checkedBy: 'enterCheckedBy', _: 'enterSomePieces' });
    const h = recordCount(emptyHandover(), flow, { i1: '11950' }, 'Pavithra', NOW, 'S01');
    const f2 = handoverFlow(job, floor, NOW, h);
    const i1 = f2.items.find((i) => i.id === 'i1');
    expect(i1).toMatchObject({ received: 11950, shortage: 50 });
    expect(i1.toComplete).toBe(flow.items.find((i) => i.id === 'i1').toComplete - 50);
  });
  it('damaged pieces are not good pieces; cannot damage more than are good and not yet packed', () => {
    const flow = handoverFlow(job, floor, NOW, emptyHandover());
    const i3 = flow.items.find((i) => i.id === 'i3');
    expect(validateDamage({ itemId: 'i3', pieces: String(i3.canDamage + 1), reason: 'cloth', checkedBy: 'Ravi' }, flow).pieces).toBe('moreThanGood');
    expect(validateDamage({ itemId: 'i3', pieces: '4', reason: 'x', checkedBy: '' }, flow)).toEqual({ reason: 'required', checkedBy: 'enterCheckedBy' });
    const h = recordDamage(emptyHandover(), flow, { itemId: 'i3', pieces: '4', reason: 'stitching', checkedBy: 'Ravi', tailorId: 'T09' }, NOW, 'S01');
    const after = handoverFlow(job, floor, NOW, h).items.find((i) => i.id === 'i3');
    expect(after).toMatchObject({ damaged: 4, good: i3.good - 4, toComplete: i3.toComplete + 4, canMarkReady: i3.canMarkReady - 4 });
  });
});

describe('inventory as the price source (client decisions 19 Dec 2026)', () => {
  const store = {};
  const DAY = 24 * 3600000;
  it('material cost uses the price of the latest stock received on or before the day of use', () => {
    const s = addReceipt(store, { item: 'thread', qty: '20', unitPrice: '340', date: '2026-12-18' }, stockItems(store), NOW, 'A01');
    const at = stockPrices(s, emptyOverlay(), NOW);
    expect(at(NOW).thread).toBe(34000);
    expect(at(NOW - DAY).thread).toBe(32000); // yesterday keeps the earlier purchase price
    const logs = [{ kind: 'thread', amount: 1, at: NOW }, { kind: 'thread', amount: 1, at: NOW - DAY }];
    expect(materialPaise(logs, at)).toBe(34000 + 32000);
  });
  it('a part cannot be fitted beyond the stock; lines of the same part are added up', () => {
    const stock = partStock(store, emptyOverlay(), floor, NOW);
    const have = stock['Drive belt'].balance;
    expect(stock['Drive belt'].unitPaise).toBe(18000);
    expect(stockShortfall([{ part: 'Drive belt', qty: String(have) }], stock)).toEqual({});
    expect(stockShortfall([{ part: 'Drive belt', qty: String(have + 1) }], stock)).toEqual({ 0: { have, need: have + 1 } });
    expect(Object.keys(stockShortfall([{ part: 'Drive belt', qty: '1' }, { part: 'Drive belt', qty: String(have) }], stock))).toEqual(['0', '1']);
    expect(stockShortfall([{ part: 'Thread guide', qty: '1' }], stock)).toEqual({ 0: { have: 0, need: 1 } }); // never received
  });
  it('"Received now" at a machine adds today\'s receipt with who entered it, so the part can be fitted', () => {
    const items = stockItems(store);
    expect(() => addStockIn(emptyOverlay(), { item: partKey('Thread guide'), qty: '0', unitPrice: '45' }, items, NOW, 'S01')).toThrow();
    const ov = addStockIn(emptyOverlay(), { item: partKey('Thread guide'), qty: '2', unitPrice: '45', supplier: 'Velu Stores' }, items, NOW, 'S01', 'M07');
    expect(receipts(store, NOW, ov).at(-1)).toMatchObject({ item: partKey('Thread guide'), qty: 2, unitPaise: 4500, by: 'S01', atMachine: 'M07', at: NOW });
    const stock = partStock(store, ov, floor, NOW);
    expect(stock['Thread guide']).toMatchObject({ balance: 2, unitPaise: 4500 });
    expect(stockShortfall([{ part: 'Thread guide', qty: '1' }], stock)).toEqual({});
  });
  it('machine service = parts fitted + labour; a repair\'s parts are counted once', () => {
    const alert = floor.flatMap((t) => t.alerts).find((a) => a.kind === 'repair' && a.machine === 'M04');
    const base = machineTable(floor, NOW, 'today', emptyOverlay()).find((r) => r.machine === 'M04');
    const ov = {
      ...fixAlert(emptyOverlay(), alert.id, NOW, 'S01', { costPaise: 25000, labourPaise: 5000 }),
      partChanges: [
        ...addPartChanges([], 'M04', [{ part: 'Feed dogs', qty: '1', cost: '200' }], 'repair', NOW, 'S01', { alertId: alert.id }),
        ...addPartChanges([], 'M04', [{ part: 'Bobbin', qty: '2', cost: '40' }], 'maintenance', NOW, 'S01'),
      ],
    };
    const m4 = machineTable(floor, NOW, 'today', ov).find((r) => r.machine === 'M04');
    expect(m4.partsPaise - base.partsPaise).toBe(20000 + 4000);
    expect(m4.labourPaise - base.labourPaise).toBe(5000);
    expect(m4.servicePaise).toBe(m4.partsPaise + m4.labourPaise);
  });
});

describe('needles by the dozen', () => {
  it('keeps pieces, and one needle change takes one piece off', () => {
    const balance = (overlay) => stockSummary({}, overlay, floor, NOW).find((x) => x.key === 'needle').balance;
    const before = balance(emptyOverlay());
    expect(balance(addConsumable(emptyOverlay(), 'M01', 'needle', 1, NOW, 'S01'))).toBe(before - 1);
    expect(stockItems({}).find((x) => x.key === 'needle').priceBy).toBe(12);
    expect(splitDozens(before)).toEqual({ d: Math.floor(before / 12), p: before % 12 });
  });
});

describe('item codes', () => {
  it('keeps the code the admin types and refuses a second use of it', () => {
    const s = setItemCode({}, 'needle', ' N-14 ', NOW, 'A01');
    expect(stockItems(s).find((x) => x.key === 'needle').code).toBe('N-14');
    expect(validateItemCode('n-14', s, 'thread')).toBe('codeTaken');
    expect(validateItemCode('n-14', s, 'needle')).toBeNull();
    expect(validateItemCode('x'.repeat(21), s, 'thread')).toBe('tooLong');
  });
});
