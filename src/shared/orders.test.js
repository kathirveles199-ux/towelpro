import { describe, it, expect } from 'vitest';
import { activeJobs, defaultBill, billAt, assignOrder, jobOfLine, lineBill, jobsForSlot } from './orders.js';
import { SAMPLE_JOB_ORDERS } from './adminData.js';
import { buildFloor, emptyOverlay, jobProgress } from '../supervisor/floor.js';
import { handoverFlow, withStatus, teamHistory } from '../supervisor/stage2.js';
import { atHour, HOUR_MS } from '../tailor/rules.js';

const NOW = atHour(Date.now(), 15) + 30 * 60000;
const active = activeJobs(SAMPLE_JOB_ORDERS, ['2490', '2481']);

describe('parallel job orders (client decisions 20 Dec 2026)', () => {
  it('active orders are listed oldest activation first; no limit', () => {
    expect(active.map((j) => j.billNo)).toEqual(['2481', '2490']);
    expect(activeJobs(SAMPLE_JOB_ORDERS, ['2481', '2490', '2493'])).toHaveLength(3);
  });
  it('sample tailors are split across active orders by machine; an added tailor waits for an assignment', () => {
    expect(defaultBill({ id: 'T03', machine: 'M03' }, active)).toBe('2481');
    expect(defaultBill({ id: 'T15', machine: 'M15' }, active)).toBe('2490');
    expect(defaultBill({ id: 'T21', machine: 'M21', sample: false }, active)).toBeNull();
    expect(defaultBill({ id: 'T21', machine: 'M21', sample: false }, active.slice(0, 1))).toBe('2481');
    expect(defaultBill({ id: 'T03', machine: 'M03' }, [])).toBeNull();
    // A third order made active does not move anyone: the supervisor assigns tailors to it.
    const three = activeJobs(SAMPLE_JOB_ORDERS, ['2481', '2490', '2493']);
    expect(defaultBill({ id: 'T15', machine: 'M15' }, three)).toBe('2490');
    const later = SAMPLE_JOB_ORDERS.map((j) => (j.billNo === '2493' ? { ...j, activatedAt: Date.parse('2026-12-20T09:00:00') } : j));
    expect(defaultBill({ id: 'T15', machine: 'M15' }, activeJobs(later, ['2481', '2493']))).toBe('2481'); // its usual order finished
  });
  it("the supervisor's latest assignment wins, from when it was made, while that order is active", () => {
    const t = { id: 'T03', machine: 'M03' };
    let ov = assignOrder(emptyOverlay(), 'T03', '2490', NOW - 2 * HOUR_MS, 'S01');
    expect(billAt(t, NOW - 3 * HOUR_MS, ov.assignments, active)).toBe('2481'); // before the assignment
    expect(billAt(t, NOW, ov.assignments, active)).toBe('2490');
    ov = assignOrder(ov, 'T03', '2481', NOW - HOUR_MS, 'S01');
    expect(billAt(t, NOW, ov.assignments, active)).toBe('2481');
    expect(billAt(t, NOW, assignOrder(emptyOverlay(), 'T03', '2493', NOW - HOUR_MS, 'S01').assignments, active)).toBe('2481'); // 2493 not active
  });
  it('the floor: every line carries its bill; a reassigned tailor works on the new order from then on', () => {
    const ov = assignOrder(emptyOverlay(), 'T03', '2490', atHour(NOW, 12), 'S01');
    const floor = buildFloor(NOW, ov, null, active);
    const t3 = floor.find((t) => t.id === 'T03');
    expect(t3.billNo).toBe('2490');
    const lines = t3.slots.flatMap((s) => s.lines.map((l) => ({ ...l, endsAt: s.endsAt })));
    expect(lines.filter((l) => l.endsAt <= atHour(NOW, 12)).every((l) => l.billNo === '2481')).toBe(true);
    expect(lines.filter((l) => l.endsAt > atHour(NOW, 13)).every((l) => l.billNo === '2490' && l.itemId.startsWith('q'))).toBe(true);
    // Progress per order counts only that order's lines; together they make the whole floor.
    const all = floor.reduce((a, t) => a + t.slots.flatMap((s) => s.lines).reduce((x, l) => x + l.qty, 0), 0);
    const p1 = jobProgress(floor, 0, active[0]); const p2 = jobProgress(floor, 0, active[1]);
    expect(p1.today + p2.today).toBe(all);
    expect(p1.tailors + p2.tailors).toBeGreaterThan(0);
  });
  it('handover and team history count each order separately', () => {
    const jobs = withStatus(SAMPLE_JOB_ORDERS, ['2481', '2490']);
    const floor = buildFloor(NOW, emptyOverlay(), null, active);
    const f1 = handoverFlow(jobs.find((j) => j.billNo === '2481'), floor, NOW);
    const f2 = handoverFlow(jobs.find((j) => j.billNo === '2490'), floor, NOW);
    const lines = floor.flatMap((t) => t.slots.flatMap((s) => s.lines));
    const today = (b) => lines.filter((l) => l.billNo === b).reduce((a, l) => a + l.qty, 0);
    expect(f1.totals.stitched).toBe(5200 + 1800 + 3400 + today('2481'));
    expect(f2.totals.stitched).toBe(4300 + 3500 + today('2490'));
    const team = (b) => teamHistory(floor, NOW, { period: 'today', billNo: b }, jobs).reduce((a, r) => a + r.submitted, 0);
    expect(team('2481')).toBe(today('2481'));
    expect(team('2490')).toBe(today('2490'));
  });
  it('lines saved before 20 Dec (no bill) belong to the order holding their item', () => {
    expect(jobOfLine({ itemId: 'q2' }, SAMPLE_JOB_ORDERS).billNo).toBe('2490');
    expect(lineBill({ itemId: 'i1' }, SAMPLE_JOB_ORDERS)).toBe('2481');
    expect(lineBill({ billNo: '2490', itemId: 'q1' }, SAMPLE_JOB_ORDERS)).toBe('2490');
  });
});

describe('entering an hour after its order was finished', () => {
  const h = (n) => n * 3600000;
  const job = (billNo, activatedAt, stitchingEndedAt) => ({ billNo, activatedAt, ...(stitchingEndedAt ? { stitchingEndedAt } : {}) });
  const slot = { startsAt: h(15), endsAt: h(16) };
  const bills = (jobs, active = []) => jobsForSlot(jobs, active, slot).map((j) => j.billNo);

  it('keeps an order finished during or after the hour', () => {
    expect(bills([job('A', h(9), h(15.5)), job('B', h(9), h(17))])).toEqual(['A', 'B']);
  });
  it('leaves out an order finished before the hour, or started after it', () => {
    expect(bills([job('A', h(9), h(15)), job('B', h(16), h(17))])).toEqual([]);
  });
  it('lists an order still being stitched once, and no order that only waits in the queue', () => {
    const active = job('C', h(9));
    expect(bills([active, { billNo: 'D' }], [active])).toEqual(['C']);
  });
});
