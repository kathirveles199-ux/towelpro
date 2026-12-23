import { describe, it, expect } from 'vitest';
import { buildFloor, emptyOverlay, fixAlert, changeMachine } from './floor.js';
import {
  validateAmount, consumableLogs, addConsumable, editConsumable, materialPaise, SAMPLE_PRICES, parseCost,
  repairsFor, machineTable, teamHistory, JOB_ORDERS, handoverFlow, emptyHandover, validateReady, validateDispatch,
  recordReady, recordDispatch, tailorDays, lastMonthSummary,
} from './stage2.js';

const at = (h, m = 0, d = 15) => new Date(2026, 11, d, h, m).getTime();

describe('machine management: consumables (S-09, BR-12, BR-13)', () => {
  it('checks quantities by kind', () => {
    expect(validateAmount('thread', '')).toBe('enterAmount');
    expect(validateAmount('thread', '0.25')).toBeNull();
    expect(validateAmount('thread', '0.255')).toBe('twoDecimals');
    expect(validateAmount('thread', '9')).toBe('tooMuchThread');
    expect(validateAmount('oil', '1.5')).toBe('wholeNumber');
    expect(validateAmount('needle', '-1')).toBe('positiveAmount');
    expect(validateAmount('needle', '2')).toBeNull();
  });

  it('adds a supervisor entry and prices it', () => {
    const floor = buildFloor(at(12));
    const before = consumableLogs('M05', at(12), 'today', emptyOverlay(), floor);
    const ov = addConsumable(emptyOverlay(), 'M05', 'needle', '2', at(12), 'S01');
    const after = consumableLogs('M05', at(12), 'today', ov, floor);
    expect(after).toHaveLength(before.length + 1);
    expect(after[0]).toMatchObject({ kind: 'needle', amount: 2, by: 'S01', source: 'supervisor' });
    expect(materialPaise(after) - materialPaise(before)).toBe(2 * SAMPLE_PRICES.needle);
    expect(() => addConsumable(emptyOverlay(), 'M05', 'oil', '0', at(12), 'S01')).toThrow();
  });

  it('a correction keeps who, when and the original figure', () => {
    const floor = buildFloor(at(17));
    const logs = consumableLogs('M01', at(17), 'd30', emptyOverlay(), floor);
    const thread = logs.find((l) => l.kind === 'thread');
    let ov = editConsumable(emptyOverlay(), thread, '0.75', at(17), 'S01');
    ov = editConsumable(ov, { ...thread, amount: 0.75 }, '1', at(17, 5), 'S01');
    const fixed = consumableLogs('M01', at(17, 6), 'd30', ov, floor).find((l) => l.id === thread.id);
    expect(fixed.amount).toBe(1);
    expect(fixed.edited).toMatchObject({ by: 'S01', was: thread.amount, at: at(17, 5) });
  });
});

describe('machine management: repairs and costs (S-08, S-10)', () => {
  it('service cost is entered when the repair is marked fixed', () => {
    expect(parseCost('')).toEqual({ paise: 0, error: null });
    expect(parseCost('450.50')).toEqual({ paise: 45050, error: null });
    expect(parseCost('-5').error).toBe('costInvalid');
    expect(parseCost('12.345').error).toBe('twoDecimals');
    const floor = buildFloor(at(11));
    const ov = fixAlert(emptyOverlay(), 'AL-T04-20261215-repair', at(10, 50), 'S01', { costPaise: 30000, note: ' Belt ' });
    const r = repairsFor('M04', at(11), 'today', buildFloor(at(11), ov), ov)[0];
    expect(r).toMatchObject({ status: 'closed', costPaise: 30000, note: 'Belt', downtimeMs: 30 * 60000 });
    expect(repairsFor('M04', at(11), 'today', floor)[0].status).toBe('open');
  });

  it('the table lists 20 machines in order, with service cost and who is on each machine after a swap', () => {
    let ov = changeMachine(emptyOverlay(), buildFloor(at(10, 30)), 'T04', 'M09', at(10, 30), 'S01');
    ov = fixAlert(ov, 'AL-T04-20261215-repair', at(10, 50), 'S01', { costPaise: 30000 });
    const rows = machineTable(buildFloor(at(12), ov), at(12), 'today', ov);
    expect(rows.map((r) => r.machine)).toEqual(Array.from({ length: 20 }, (_, i) => `M${String(i + 1).padStart(2, '0')}`));
    expect(rows[3]).toMatchObject({ machine: 'M04', tailorName: 'Anitha', servicePaise: 30000 });
    expect(rows[8]).toMatchObject({ machine: 'M09', tailorName: 'Ramesh' });
    const month = machineTable(buildFloor(at(12)), at(12), 'd30');
    expect(month.find((r) => r.machine === 'M18').servicePaise).toBe(210000);
  });
});

describe('employee development (S-11, S-12)', () => {
  it('most approved pieces first, with speed and quality together', () => {
    const rows = teamHistory(buildFloor(at(17, 30)), at(17, 30), { period: 'd7' });
    expect(rows).toHaveLength(20);
    for (let i = 1; i < rows.length; i++) expect(rows[i - 1].approved).toBeGreaterThanOrEqual(rows[i].approved);
    const r = rows[0];
    expect(r.days).toBe(7);
    expect(r.returnPct).toBeCloseTo((r.returned / r.submitted) * 100);
    expect(r.perHour).toBeGreaterThan(20);
  });

  it('filters by period, bill number and customer', () => {
    const floor = buildFloor(at(17, 30));
    expect(teamHistory(floor, at(17, 30), { period: 'today' })[0].days).toBe(1);
    expect(teamHistory(floor, at(17, 30), { period: 'd15' })[0].days).toBe(15);
    expect(teamHistory(floor, at(17, 30), { period: 'd7', billNo: '2476' })[0].days).toBe(2);
    expect(teamHistory(floor, at(17, 30), { period: 'd7', company: 'Sample Textiles' })[0].days).toBe(5);
  });
});

describe('production handover (S-13 to S-15)', () => {
  const now = at(16);
  const job = JOB_ORDERS[0];

  it('shows the flow per item: arrival, stitching, to complete, ready, dispatched', () => {
    const f = handoverFlow(job, buildFloor(now), now);
    expect(f.items).toHaveLength(3);
    const i1 = f.items[0];
    expect(i1.toComplete).toBe(i1.quantity - i1.approved);
    expect(i1.canMarkReady).toBe(i1.approved - i1.ready);
    expect(i1.canDispatch).toBe(i1.ready - i1.dispatched);
    expect(f.complete).toBe(false);
    expect(handoverFlow(JOB_ORDERS[1], [], now).complete).toBe(true);
  });

  it('ready to dispatch: per item, never more than approved (BR-10)', () => {
    const f = handoverFlow(job, buildFloor(now), now);
    expect(validateReady({}, f)).toEqual({ _: 'enterSomePieces' });
    expect(validateReady({ i1: String(f.items[0].canMarkReady + 1) }, f)).toEqual({ i1: 'moreThanApproved' });
    expect(validateReady({ i2: '2.5' }, f)).toEqual({ i2: 'wholeNumber' });
    const h = recordReady(emptyHandover(), f, { i1: '100', i3: '' }, now, 'S01');
    const after = handoverFlow(job, buildFloor(now), now, h);
    expect(after.items[0].ready).toBe(f.items[0].ready + 100);
    expect(h.ready[0].items).toEqual({ i1: 100 });
  });

  it('dispatch: partial, needs date and received by, never more than ready (S-15, BR-11)', () => {
    const f = handoverFlow(job, buildFloor(now), now);
    const ok = { date: '2026-12-15', sentBy: 'S01', receivedBy: 'Ravi', phone: '+91 98765-43210', items: { i1: '500' } };
    expect(validateDispatch(ok, f, now)).toEqual({});
    expect(validateDispatch({ ...ok, receivedBy: ' ' }, f, now)).toEqual({ receivedBy: 'enterReceivedBy' });
    expect(validateDispatch({ ...ok, sentBy: '', phone: '12345' }, f, now)).toEqual({ sentBy: 'enterSentBy', phone: 'enterPhone' });
    expect(validateDispatch({ ...ok, date: '2026-12-16' }, f, now)).toEqual({ date: 'futureDate' });
    expect(validateDispatch({ ...ok, items: { i1: String(f.items[0].canDispatch + 1) } }, f, now)).toEqual({ i1: 'moreThanReady' });
    const h = recordDispatch(emptyHandover(), f, ok, now, 'S01');
    const after = handoverFlow(job, buildFloor(now), now, h);
    expect(after.items[0].dispatched).toBe(f.items[0].dispatched + 500);
    expect(after.dispatches[0]).toMatchObject({ sentBy: 'S01', receivedBy: 'Ravi', phone: '9876543210', items: { i1: 500 } });
  });
});

describe('history periods (19 Dec 2026)', () => {
  const now = at(17, 30);
  const floor = buildFloor(now);
  it('Team has a 15-day period that covers 15 days', () => {
    const d15 = teamHistory(floor, now, { period: 'd15' });
    const d7 = teamHistory(floor, now, { period: 'd7' });
    const t = (rows) => rows.find((r) => r.tailorId === 'T07');
    expect(t(d15).days).toBeGreaterThan(t(d7).days);
    expect(Math.max(...t(d15).perDay.map((d) => d.daysAgo))).toBeLessThanOrEqual(14);
  });
  it("a tailor's last 7 days match the supervisor's Team figures for the same days", () => {
    const mine = tailorDays('T07', now, 7);
    expect(mine).toHaveLength(7);
    expect(mine[0].daysAgo).toBe(1);
    const team = teamHistory(floor, now, { period: 'd15' }).find((r) => r.tailorId === 'T07');
    for (const d of mine.filter((x) => x.present)) {
      const same = team.perDay.find((p) => p.daysAgo === d.daysAgo);
      expect([d.submitted, d.approved, d.returned]).toEqual([same.submitted, same.approved, same.returned]);
      expect(d.earningsPaise).toBeGreaterThan(0);
    }
    expect(tailorDays('T99', now, 7).every((d) => !d.present)).toBe(true); // unknown or new tailor: nothing yet
  });
  it("last completed month: on 15 Dec it is November, added up from the same days", () => {
    const m = lastMonthSummary('T07', now);
    expect(new Date(m.monthStart).getMonth()).toBe(10); // November
    const n = Math.round((now - m.monthStart) / 86400000);
    const nov = tailorDays('T07', now, n + 1).filter((d) => d.present && new Date(d.date).getMonth() === 10);
    expect(m.daysWorked).toBe(nov.length);
    expect(m.earningsPaise).toBe(nov.reduce((a, d) => a + d.earningsPaise, 0));
    expect(m.earningsPaise).toBeGreaterThan(0);
    expect(lastMonthSummary('T99', now).daysWorked).toBe(0);
  });
});
