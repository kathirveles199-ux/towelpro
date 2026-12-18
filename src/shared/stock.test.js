import { describe, it, expect } from 'vitest';
import { validatePartLine, addPartChanges, partsFor, linesTotalPaise, DEFAULT_PARTS } from './parts.js';
import { stockItems, stockSummary, validateReceipt, addReceipt, setMinLevel, partKey, lastPrice } from './stock.js';
import { machineTable, handoverFlow, validateCount, recordCount, validateDamage, recordDamage, emptyHandover, withStatus } from '../supervisor/stage2.js';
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
