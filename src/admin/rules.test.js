import { describe, it, expect } from 'vitest';
import {
  emptyStore, rupeesToPaise, blankJob, validateJobOrder, createJobOrder, makeActive, jobStatus,
  validatePrices, setPrices, staffList, nextId, validateEmployee, addEmployee, employeeCard, costSummary,
} from './rules.js';
import { buildFloor, emptyOverlay, ROSTER } from '../supervisor/floor.js';
import { adminData } from '../shared/adminData.js';

const NOW = new Date('2026-12-18T15:30:00').getTime();
const goodJob = () => ({
  ...blankJob('2026-12-18'), billNo: '2501', company: 'Sample Mills', receivedTime: '10:00', receivedBy: 'Owner', deadline: '2026-12-30',
  rates: { '1/4': '0.30', '1/2': '0.85', '3/4': '1.10' },
  items: [{ name: 'Bath towel', towelType: 'Terry', dimensions: '70 x 140 cm', colours: 'White, Navy', quantity: '4000' }],
});

describe('money', () => {
  it('turns rupees into paise and refuses bad amounts', () => {
    expect(rupeesToPaise('0.85', 10)).toEqual({ paise: 85 });
    expect(rupeesToPaise('320', 100000)).toEqual({ paise: 32000 });
    expect(rupeesToPaise('', 10).error).toBe('required');
    expect(rupeesToPaise('0', 10).error).toBe('positiveAmount');
    expect(rupeesToPaise('-1', 10).error).toBe('positiveAmount');
    expect(rupeesToPaise('0.855', 10).error).toBe('twoDecimals');
    expect(rupeesToPaise('12', 10).error).toBe('tooHigh');
  });
});

describe('job orders', () => {
  const store = emptyStore();
  it('accepts a complete job order', () => {
    expect(validateJobOrder(goodJob(), store.jobOrders)).toEqual({});
  });
  it('lists every missing or wrong field', () => {
    const d = { ...goodJob(), billNo: '2481', deadline: '2026-12-01', rates: { '1/4': '', '1/2': '20', '3/4': '1' },
      items: [{ name: '', towelType: '', dimensions: '', colours: ' , ', quantity: '12.5' }] };
    const e = validateJobOrder(d, store.jobOrders);
    expect(e.billNo).toBe('billTaken');
    expect(e.deadline).toBe('deadlineBeforeReceived');
    expect(e['rate.1/4']).toBe('required');
    expect(e['rate.1/2']).toBe('rateTooHigh');
    expect(e['rate.3/4']).toBeUndefined();
    expect(e['items.0.towelType']).toBe('required');
    expect(e['items.0.colours']).toBe('required');
    expect(e['items.0.quantity']).toBe('wholeNumber');
    expect(validateJobOrder({ ...goodJob(), items: [] }, []).items).toBe('needItem');
    expect(validateJobOrder({ ...goodJob(), billNo: 'bill 1' }, []).billNo).toBe('billFormat');
  });
  it('a bill number cannot be reused, whatever the letter case', () => {
    const s = createJobOrder(store, { ...goodJob(), billNo: 'A-77' }, NOW, 'A01');
    expect(validateJobOrder({ ...goodJob(), billNo: 'a-77' }, s.jobOrders).billNo).toBe('billTaken');
  });
  it('a new order waits in the queue, with rates in paise and item ids', () => {
    const s = createJobOrder(store, goodJob(), NOW, 'A01');
    const j = s.jobOrders.at(-1);
    expect(s.activeBill).toBe('2481');
    expect(jobStatus(j, s.activeBill)).toBe('queued');
    expect(j.stitchRates).toEqual([{ stitch: '1/4', ratePaise: 30 }, { stitch: '1/2', ratePaise: 85 }, { stitch: '3/4', ratePaise: 110 }]);
    expect(j.items[0]).toMatchObject({ id: '2501-1', colours: ['White', 'Navy'], quantity: 4000 });
    expect(s.log.at(-1)).toMatchObject({ action: 'createJob', by: 'A01' });
    expect(() => createJobOrder(store, { ...goodJob(), company: '' }, NOW, 'A01')).toThrow();
  });
  it('Make active switches the floor; the old order stops stitching but stays for dispatch', () => {
    const s = makeActive(createJobOrder(store, goodJob(), NOW, 'A01'), '2501', NOW + 1000, 'A01');
    expect(s.activeBill).toBe('2501');
    const old = s.jobOrders.find((j) => j.billNo === '2481');
    expect(old.stitchingEndedAt).toBe(NOW + 1000);
    expect(jobStatus(old, s.activeBill)).toBe('stitchingDone');
    expect(jobStatus(old, s.activeBill, true)).toBe('complete');
    expect(() => makeActive(s, '2501', NOW, 'A01')).toThrow();
    expect(() => makeActive(s, 'nope', NOW, 'A01')).toThrow();
    // Every mode reads the same store: the floor now uses the new order's items and rates.
    const shared = adminData(s);
    const floor = buildFloor(NOW, emptyOverlay(), null, shared.activeJob);
    const lines = floor.flatMap((t) => t.slots.flatMap((sl) => sl.lines));
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.every((l) => l.itemId === '2501-1' && [30, 85, 110].includes(l.ratePaise))).toBe(true);
  });
});

describe('prices', () => {
  it('validates and keeps a dated history of changes', () => {
    expect(validatePrices({ thread: '', needle: '8', oil: 'x' })).toEqual({ thread: 'required', oil: 'positiveAmount' });
    const s0 = emptyStore();
    expect(setPrices(s0, { thread: '320', needle: '8', oil: '15' }, NOW, 'A01')).toBe(s0); // nothing changed
    const s = setPrices(s0, { thread: '340', needle: '8', oil: '15' }, NOW, 'A01');
    expect(s.prices).toEqual({ thread: 34000, needle: 800, oil: 1500 });
    expect(s.priceLog).toEqual([{ at: NOW, by: 'A01', from: s0.prices, to: s.prices }]);
  });
});

describe('employees', () => {
  const staff = staffList(emptyStore());
  const good = { name: 'Priya', role: 'tailor', id: 'T21', pin: '2468', phone: '98765 43210', salary: '', joinedOn: '2026-12-01', designation: 'Tailor' };
  it('suggests the next free id for the role', () => {
    expect(nextId(staff, 'tailor')).toBe('T21');
    expect(nextId(staff, 'helper')).toBe('H05');
    expect(nextId(staff, 'supervisor')).toBe('S03');
  });
  it('checks name, id, 4-digit PIN and an Indian mobile number', () => {
    expect(validateEmployee(good, staff)).toEqual({});
    expect(validateEmployee({ ...good, phone: '+91 98765-43210' }, staff)).toEqual({});
    const e = validateEmployee({ name: '', role: 'tailor', id: 'T07', pin: '12a4', phone: '12345', salary: '', joinedOn: '2026-12-01' }, staff);
    expect(e).toEqual({ name: 'required', id: 'idTaken', pin: 'pinFormat', phone: 'phoneFormat' });
    expect(validateEmployee({ ...good, id: 'H21' }, staff).id).toBe('idFormat');
    expect(validateEmployee({ ...good, role: 'helper', id: 'H05', salary: '' }, staff).salary).toBe('required');
  });
  it('adds the employee with a clean phone number', () => {
    const s = addEmployee(emptyStore(), good, staff, NOW, 'A01');
    expect(s.employees[0]).toMatchObject({ id: 'T21', phone: '9876543210', role: 'tailor', joinedOn: '2026-12-01', designation: 'Tailor' });
    expect(validateEmployee({ ...good, id: 'T22', joinedOn: '2027-01-01', today: '2026-12-18', designation: 'x'.repeat(31) }, staff)).toEqual({ joinedOn: 'futureDate', designation: 'tooLong' });
    expect(validateEmployee({ ...good, id: 'T22', photo: 'data:text/plain;base64,AAAA' }, staff)).toEqual({ photo: 'photoTooBig' });
    expect(staffList(s)).toHaveLength(staff.length + 1);
    expect(() => addEmployee(s, good, staffList(s), NOW, 'A01')).toThrow();
  });
});

describe('employee card and costs', () => {
  const floor = buildFloor(NOW, emptyOverlay(), null);
  it('adds up a tailor over the period, today included', () => {
    const t = ROSTER.find((r) => r.id === 'T04');
    const today = employeeCard({ ...t, role: 'tailor', sample: true }, floor, NOW, 'today');
    const week = employeeCard({ ...t, role: 'tailor', sample: true }, floor, NOW, 'd7');
    expect(today.presentDays).toBe(1);
    expect(week.presentDays).toBe(7);
    expect(week.submitted).toBeGreaterThan(today.submitted);
    expect(week.approved + week.returned).toBeLessThanOrEqual(week.submitted);
    expect(week.perDay[0].rates.length).toBeGreaterThan(0);
    expect(today.machines).toEqual(['M04']);
    expect(today.repairs.some((r) => r.machine === 'M04')).toBe(true); // sample breakdown at 10:20
    expect(today.earningsPaise).toBe(floor.find((x) => x.id === 'T04').slots.flatMap((s) => s.lines)
      .reduce((a, l) => a + (l.approved ?? 0) * l.ratePaise, 0));
  });
  it('a new employee with no work yet shows zeros', () => {
    const c = employeeCard({ id: 'T21', name: 'Priya', role: 'tailor' }, floor, NOW, 'd7');
    expect(c).toMatchObject({ presentDays: 0, submitted: 0, earningsPaise: 0 });
  });
  it('cost per piece = wages + materials + service, divided by approved pieces', () => {
    const c = costSummary(floor, NOW, emptyOverlay(), emptyStore().prices);
    expect(c.totalPaise).toBe(c.wagesPaise + c.materialPaise + c.servicePaise);
    expect(c.perPiecePaise).toBe(Math.round(c.totalPaise / c.approved));
    const dearer = costSummary(floor, NOW, emptyOverlay(), { thread: 64000, needle: 1600, oil: 3000 });
    expect(dearer.materialPaise).toBeGreaterThan(c.materialPaise);
  });
});

describe('editing a queued job order', () => {
  it('can change a queued order but not the active one', async () => {
    const { jobToDraft, updateQueuedJob } = await import('./rules.js');
    const s0 = emptyStore();
    const queued = s0.jobOrders.find((j) => j.billNo === '2490');
    const draft = jobToDraft(queued);
    expect(validateJobOrder(draft, s0.jobOrders.filter((j) => j.billNo !== '2490'))).toEqual({});
    const s = updateQueuedJob(s0, '2490', { ...draft, deadline: '2027-01-15', items: [...draft.items, { name: 'Hand towel', towelType: 'Terry', dimensions: '40 x 60 cm', colours: 'Grey', quantity: '900' }] }, NOW, 'A01');
    const j = s.jobOrders.find((x) => x.billNo === '2490');
    expect(j.deadline).toBe('2027-01-15');
    expect(j.items).toHaveLength(draft.items.length + 1);
    expect(j.stitchRates.map((r) => r.ratePaise)).toEqual(queued.stitchRates.map((r) => r.ratePaise));
    expect(s.jobOrders).toHaveLength(s0.jobOrders.length);
    expect(() => updateQueuedJob(s0, '2481', jobToDraft(s0.jobOrders[0]), NOW, 'A01')).toThrow();
  });
});

describe('earlier days', () => {
  it('a sample breakdown on an earlier day was fixed, so the day is not cut short', async () => {
    const { pastSampleDay } = await import('../supervisor/floor.js');
    const { atHour, HOUR_MS } = await import('../tailor/rules.js');
    const t04 = ROSTER.find((r) => r.id === 'T04'); const t05 = ROSTER.find((r) => r.id === 'T05');
    const y = atHour(NOW, 0) - 24 * HOUR_MS;
    const broken = pastSampleDay(t04, y); const normal = pastSampleDay(t05, y);
    expect(broken.alerts.every((a) => a.status === 'closed')).toBe(true);
    expect(broken.slots.length).toBe(9);
    const qty = (d) => d.slots.flatMap((s) => s.lines).reduce((a, l) => a + l.qty, 0);
    expect(qty(broken)).toBeGreaterThan(qty(normal) * 0.7); // only ~40 minutes lost, not the whole day
  });
});

describe('made active by mistake (move back, cancel, restore)', () => {
  it('moves the order back to the queue and makes the one it replaced active again', async () => {
    const { moveBackToQueue, canMoveBack } = await import('./rules.js');
    const s1 = makeActive(createJobOrder(emptyStore(), goodJob(), NOW, 'A01'), '2501', NOW + 1000, 'S01');
    expect(canMoveBack(s1, '2501')).toBe(true);
    expect(canMoveBack(s1, '2481')).toBe(false);
    const s2 = moveBackToQueue(s1, '2501', NOW + 5000, 'A01');
    expect(s2.activeBill).toBe('2481');
    const back = s2.jobOrders.find((j) => j.billNo === '2501');
    const prev = s2.jobOrders.find((j) => j.billNo === '2481');
    expect(jobStatus(back, s2.activeBill)).toBe('queued');
    expect(back.activeSpells).toEqual([{ from: NOW + 1000, to: NOW + 5000, by: 'S01' }]);
    expect(prev.stitchingEndedAt).toBeUndefined();
    expect(s2.log.at(-1)).toMatchObject({ action: 'moveBack', billNo: '2501', activeAgain: '2481', by: 'A01' });
    expect(() => moveBackToQueue(s2, '2501', NOW, 'A01')).toThrow();
  });
  it('a moved-back order keeps its item ids when edited, and its items cannot be removed', async () => {
    const { moveBackToQueue, updateQueuedJob, jobToDraft } = await import('./rules.js');
    const two = { ...goodJob(), items: [...goodJob().items, { name: 'Hand', towelType: 'Terry', dimensions: '40 x 60 cm', colours: 'Grey', quantity: '900' }] };
    const s = moveBackToQueue(makeActive(createJobOrder(emptyStore(), two, NOW, 'A01'), '2501', NOW, 'A01'), '2501', NOW + 1, 'A01');
    const d = jobToDraft(s.jobOrders.find((j) => j.billNo === '2501'));
    expect(() => updateQueuedJob(s, '2501', { ...d, items: d.items.slice(1) }, NOW, 'A01')).toThrow();
    const e = updateQueuedJob(s, '2501', { ...d, items: [...d.items, { ...d.items[0], name: 'Face' }] }, NOW, 'A01');
    const j = e.jobOrders.find((x) => x.billNo === '2501');
    expect(j.items.map((i) => i.id)).toEqual(['2501-1', '2501-2', '2501-3']);
    expect(j.activeSpells).toHaveLength(1);
  });
  it('cancels a queued order (kept for the record) and can restore it', async () => {
    const { cancelJob, restoreJob } = await import('./rules.js');
    const s0 = emptyStore();
    expect(() => cancelJob(s0, '2481', '', NOW, 'A01')).toThrow(); // the active order cannot be cancelled
    const s = cancelJob(s0, '2490', 'Customer withdrew', NOW, 'A01');
    const j = s.jobOrders.find((x) => x.billNo === '2490');
    expect(jobStatus(j, s.activeBill)).toBe('cancelled');
    expect(j).toMatchObject({ cancelledBy: 'A01', cancelReason: 'Customer withdrew' });
    expect(() => makeActive(s, '2490', NOW, 'A01')).toThrow();
    expect(jobStatus(restoreJob(s, '2490', NOW, 'A01').jobOrders.find((x) => x.billNo === '2490'), '2481')).toBe('queued');
  });
});

describe('prices by date', () => {
  it('a new price applies from the start of the day it was saved; earlier days keep the old one', async () => {
    const { priceOn } = await import('../shared/adminData.js');
    const { materialPaise } = await import('../supervisor/stage2.js');
    const s = setPrices(emptyStore(), { thread: '640', needle: '8', oil: '15' }, NOW, 'A01');
    const at = (t) => priceOn(s.prices, s.priceLog, t);
    const morning = new Date(NOW); morning.setHours(9, 0, 0, 0);
    expect(at(morning.getTime()).thread).toBe(64000);
    expect(at(morning.getTime() - 24 * 3600000).thread).toBe(32000);
    const logs = [{ kind: 'thread', amount: 1, at: morning.getTime() }, { kind: 'thread', amount: 1, at: morning.getTime() - 24 * 3600000 }];
    expect(materialPaise(logs, at)).toBe(64000 + 32000);
    expect(materialPaise(logs, s.prices)).toBe(128000); // a plain price list still works
  });
});
