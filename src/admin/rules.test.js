import { assignOrder } from '../shared/orders.js';
import { describe, it, expect } from 'vitest';
import {
  emptyStore, rupeesToPaise, blankJob, validateJobOrder, createJobOrder, makeActive, jobStatus,
  staffList, nextId, validateEmployee, addEmployee, employeeCard, costSummary, validatePay, payFields,
} from './rules.js';
import { buildFloor, emptyOverlay, ROSTER } from '../supervisor/floor.js';
import { adminData } from '../shared/adminData.js';

const NOW = new Date('2026-12-18T15:30:00').getTime();
const RATES = { '1/4': '0.30', '1/2': '0.85', '3/4': '1.10' };
const goodJob = () => ({
  ...blankJob('2026-12-18'), billNo: '2501', company: 'Sample Mills', receivedTime: '10:00', receivedBy: 'Owner', deadline: '2026-12-30',
  items: [{ rates: RATES, name: 'Bath towel', towelType: 'Terry', dimensions: '70 x 140 cm', colours: 'White, Navy', quantity: '4000' }],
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
    const d = { ...goodJob(), billNo: '2481', deadline: '2026-12-01',
      items: [{ rates: { '1/4': '', '1/2': '20', '3/4': '1' }, name: '', towelType: '', dimensions: '', colours: ' , ', quantity: '12.5' }] };
    const e = validateJobOrder(d, store.jobOrders);
    expect(e.billNo).toBe('billTaken');
    expect(e.deadline).toBe('deadlineBeforeReceived');
    expect(e['items.0.rate.1/4']).toBe('required');
    expect(e['items.0.rate.1/2']).toBe('rateTooHigh');
    expect(e['items.0.rate.3/4']).toBeUndefined();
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
    expect(s.activeBills).toEqual(['2481', '2490']);
    expect(jobStatus(j, s.activeBills)).toBe('queued');
    expect(j.items[0].rates).toEqual({ '1/4': 30, '1/2': 85, '3/4': 110 });
    expect(j.items[0]).toMatchObject({ id: '2501-1', colours: ['White', 'Navy'], quantity: 4000 });
    expect(s.log.at(-1)).toMatchObject({ action: 'createJob', by: 'A01' });
    expect(() => createJobOrder(store, { ...goodJob(), company: '' }, NOW, 'A01')).toThrow();
  });
  it('Make active adds the order alongside the others (parallel orders, 20 Dec 2026)', () => {
    const s = makeActive(createJobOrder(store, goodJob(), NOW, 'A01'), '2501', NOW + 1000, 'A01');
    expect(s.activeBills).toEqual(['2481', '2490', '2501']);
    expect(s.jobOrders.find((j) => j.billNo === '2481').stitchingEndedAt).toBeUndefined(); // others carry on
    expect(jobStatus(s.jobOrders.find((j) => j.billNo === '2501'), s.activeBills)).toBe('active');
    expect(() => makeActive(s, '2501', NOW, 'A01')).toThrow();
    expect(() => makeActive(s, 'nope', NOW, 'A01')).toThrow();
    // Every mode reads the same store: three orders on the floor. Nobody moves by itself: until the
    // supervisor assigns tailors to 2501 there are no pieces on it; then that tailor's lines carry 2501.
    const shared = adminData(s);
    expect(shared.activeJobs.map((j) => j.billNo)).toEqual(['2481', '2490', '2501']);
    const bills = (ov) => new Set(buildFloor(NOW, ov, null, shared.activeJobs).flatMap((t) => t.slots.flatMap((sl) => sl.lines)).map((l) => l.billNo));
    expect(bills(emptyOverlay())).toEqual(new Set(['2481', '2490']));
    const ov = assignOrder(emptyOverlay(), 'T05', '2501', NOW - 12 * 3600000, 'S01');
    expect(bills(ov)).toEqual(new Set(['2481', '2490', '2501']));
    const lines = buildFloor(NOW, ov, null, shared.activeJobs).flatMap((t) => t.slots.flatMap((sl) => sl.lines));
    const l = lines.find((x) => x.billNo === '2501');
    expect(l.itemId).toBe('2501-1');
    expect([30, 85, 110]).toContain(l.ratePaise);
  });
  it('Finish stitching takes an order off the floor; it stays for dispatch and can be reopened', async () => {
    const { finishStitching } = await import('./rules.js');
    const s = finishStitching(store, '2481', NOW, 'A01');
    expect(s.activeBills).toEqual(['2490']);
    const old = s.jobOrders.find((j) => j.billNo === '2481');
    expect(old.stitchingEndedAt).toBe(NOW);
    expect(jobStatus(old, s.activeBills)).toBe('stitchingDone');
    expect(jobStatus(old, s.activeBills, true)).toBe('complete');
    expect(() => finishStitching(s, '2481', NOW, 'A01')).toThrow();
    const r = makeActive(s, '2481', NOW + 1, 'A01'); // reopened
    expect(r.activeBills).toEqual(['2490', '2481']);
    expect(r.jobOrders.find((j) => j.billNo === '2481')).toMatchObject({ reopenedBy: 'A01', activatedAt: old.activatedAt });
    expect(r.log.at(-1).action).toBe('reopenStitching');
    // Saved before 20 Dec with one activeBill: still read correctly.
    const legacy = { ...store, activeBill: '2481' }; delete legacy.activeBills;
    expect(adminData(legacy).activeBills).toEqual(['2481']);
  });
});

describe('employees', () => {
  const staff = staffList(emptyStore());
  const good = { name: 'Priya', role: 'tailor', id: 'T21', pin: '246813', phone: '98765 43210', salary: '', joinedOn: '2026-12-01', designation: 'Tailor' };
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
  it('cost per piece = wages, salaries, materials, service and expenses, divided by approved pieces', () => {
    const c = costSummary(floor, NOW, emptyOverlay(), emptyStore().prices);
    expect(c.totalPaise).toBe(c.wagesPaise + c.helperPaise + c.salaryPaise + c.materialPaise + c.servicePaise + c.expensePaise);
    expect(c.perPiecePaise).toBe(Math.round(c.totalPaise / c.approved));
    const dearer = costSummary(floor, NOW, emptyOverlay(), { thread: 64000, needle: 1600, oil: 3000 });
    expect(dearer.materialPaise).toBeGreaterThan(c.materialPaise);
  });
});

describe('editing a queued job order', () => {
  it('can change a queued order but not the active one', async () => {
    const { jobToDraft, updateQueuedJob } = await import('./rules.js');
    const s0 = emptyStore();
    const queued = s0.jobOrders.find((j) => j.billNo === '2493');
    const draft = jobToDraft(queued);
    expect(validateJobOrder(draft, s0.jobOrders.filter((j) => j.billNo !== '2493'))).toEqual({});
    const s = updateQueuedJob(s0, '2493', { ...draft, deadline: '2027-01-15', items: [...draft.items, { rates: RATES, name: 'Hand towel', towelType: 'Terry', dimensions: '40 x 60 cm', colours: 'Grey', quantity: '900' }] }, NOW, 'A01');
    const j = s.jobOrders.find((x) => x.billNo === '2493');
    expect(j.deadline).toBe('2027-01-15');
    expect(j.items).toHaveLength(draft.items.length + 1);
    expect(j.items.slice(0, 2).map((i) => i.rates)).toEqual(queued.items.map((i) => i.rates));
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
  it('moves an active order back to the queue; the others stay active', async () => {
    const { moveBackToQueue, canMoveBack } = await import('./rules.js');
    const s1 = makeActive(createJobOrder(emptyStore(), goodJob(), NOW, 'A01'), '2501', NOW + 1000, 'S01');
    expect(canMoveBack(s1, '2501')).toBe(true);
    expect(canMoveBack(s1, '2481')).toBe(true); // any active order made active by mistake
    expect(canMoveBack(s1, '2493')).toBe(false); // queued
    const s2 = moveBackToQueue(s1, '2501', NOW + 5000, 'A01');
    expect(s2.activeBills).toEqual(['2481', '2490']); // the other active orders are not affected
    const back = s2.jobOrders.find((j) => j.billNo === '2501');
    expect(jobStatus(back, s2.activeBills)).toBe('queued');
    expect(back.activeSpells).toEqual([{ from: NOW + 1000, to: NOW + 5000, by: 'S01' }]);
    expect(s2.log.at(-1)).toMatchObject({ action: 'moveBack', billNo: '2501', by: 'A01' });
    expect(() => moveBackToQueue(s2, '2501', NOW, 'A01')).toThrow();
  });
  it('a moved-back order keeps its item ids when edited, and its items cannot be removed', async () => {
    const { moveBackToQueue, updateQueuedJob, jobToDraft } = await import('./rules.js');
    const two = { ...goodJob(), items: [...goodJob().items, { rates: RATES, name: 'Hand', towelType: 'Terry', dimensions: '40 x 60 cm', colours: 'Grey', quantity: '900' }] };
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
    const s = cancelJob(s0, '2493', 'Customer withdrew', NOW, 'A01');
    const j = s.jobOrders.find((x) => x.billNo === '2493');
    expect(jobStatus(j, s.activeBills)).toBe('cancelled');
    expect(j).toMatchObject({ cancelledBy: 'A01', cancelReason: 'Customer withdrew' });
    expect(() => makeActive(s, '2493', NOW, 'A01')).toThrow();
    expect(jobStatus(restoreJob(s, '2493', NOW, 'A01').jobOrders.find((x) => x.billNo === '2493'), ['2481', '2490'])).toBe('queued');
  });
});


describe('monthly salary is optional', () => {
  it('accepts a supervisor without one, and still needs a helper daily wage', () => {
    expect(validatePay('supervisor', '')).toBeNull();
    expect(payFields('supervisor', '')).toEqual({ salaryPaise: null });
    expect(validatePay('helper', '')).toBeTruthy();
  });
});
