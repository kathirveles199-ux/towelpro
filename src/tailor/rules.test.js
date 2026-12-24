import { describe, it, expect } from 'vitest';
import {
  HOUR_MS, firstSlotWindow, nextStandardWindow, overtimeWindow, pausedWithin, slotWorkedMs,
  validateLine, balanceWarning, rateFor, todaysTotals, earningsPaise, shiftHours, formatClock, dueSlots, runningSlot, hourState, repairHit,
} from './rules.js';
import { reducer, initialState, clockNow } from './state.js';
import { ACTIVE_JOB_ORDER as job } from './sampleData.js';

// Local factory time on 15 Dec 2026 (constructed in local time, so tests pass in any time zone).
const at = (h, m = 0) => new Date(2026, 11, 15, h, m).getTime();
const MIN = 60000;
const run = (state, ...actions) => actions.reduce((s, a) => reducer(s, a), state);
const start = (t) => reducer({ ...initialState, tailorId: 'T07' }, { type: 'START_SHIFT', now: t });
const line = (itemId, stitch, qty, colour = 'White') => ({ itemId, stitch, colour, qty: String(qty), ratePaise: rateFor(job, stitch, itemId) });

describe('clock slots (T-05)', () => {
  it('a late start gets a short slot ending on the clock hour', () => {
    expect(firstSlotWindow(at(9, 40))).toEqual({ startsAt: at(9, 40), endsAt: at(10) });
  });
  it('an early start joins the 9–10 slot', () => {
    expect(firstSlotWindow(at(8, 45))).toEqual({ startsAt: at(8, 45), endsAt: at(10) });
  });
  it('the last standard slot is 5–6; there is no standard slot after 6', () => {
    expect(nextStandardWindow(at(17))).toEqual({ startsAt: at(17), endsAt: at(18) });
    expect(nextStandardWindow(at(18))).toBeNull();
    expect(firstSlotWindow(at(18, 5))).toBeNull();
  });
  it('an overtime slot runs to the next clock hour (T-20)', () => {
    expect(overtimeWindow(at(18, 10))).toEqual({ startsAt: at(18, 10), endsAt: at(19) });
  });
});

describe('slots through the day', () => {
  it('Start at 9:40 → 9:40–10:00, then 10–11 on the clock', () => {
    let s = start(at(9, 40));
    s = reducer(s, { type: 'TICK', now: at(10, 0) });
    expect(s.shift.slots.map((x) => [x.startsAt, x.endsAt, x.status])).toEqual([
      [at(9, 40), at(10), 'due'], [at(10), at(11), 'running'],
    ]);
  });

  it('a phone that slept catches up: several slots become due at once', () => {
    let s = start(at(9));
    s = reducer(s, { type: 'TICK', now: at(12, 15) });
    expect(dueSlots(s.shift)).toHaveLength(3);
    expect(runningSlot(s.shift)).toMatchObject({ startsAt: at(12), endsAt: at(13) });
  });

  it('a full day has 9 standard slots and then asks about overtime', () => {
    let s = start(at(9));
    s = reducer(s, { type: 'TICK', now: at(18, 1) });
    expect(s.shift.slots).toHaveLength(9);
    expect(runningSlot(s.shift)).toBeNull();
    expect(s.shift.afterHours).toBe(true);
  });

  it('overtime adds one clock hour at a time, then asks again (T-20)', () => {
    let s = start(at(17, 30));
    s = run(s, { type: 'TICK', now: at(18) }, { type: 'ADD_OVERTIME', now: at(18, 2) });
    expect(runningSlot(s.shift)).toMatchObject({ startsAt: at(18, 2), endsAt: at(19), overtime: true });
    s = reducer(s, { type: 'TICK', now: at(19) });
    expect(runningSlot(s.shift)).toBeNull();
    expect(s.shift.afterHours).toBe(true);
  });

  it('starting after 6 PM offers overtime only', () => {
    const s = start(at(18, 20));
    expect(s.shift.slots).toHaveLength(0);
    expect(s.shift.afterHours).toBe(true);
  });
});

describe('pauses (T-08, BR-15)', () => {
  it('a pause does not move the slot end; it only reduces working time', () => {
    let s = start(at(10));
    s = run(s, { type: 'PAUSE', reason: 'break', now: at(10, 20) }, { type: 'RESUME', now: at(10, 35) }, { type: 'TICK', now: at(11) });
    const first = s.shift.slots[0];
    expect(first.closedAt).toBe(at(11));
    expect(slotWorkedMs(first, s.shift.pauses, at(11, 30))).toBe(45 * MIN);
  });
  it('a pause that crosses the hour is split between the two slots', () => {
    expect(pausedWithin([{ since: at(10, 50), until: at(11, 10) }], at(10), at(11))).toBe(10 * MIN);
    expect(pausedWithin([{ since: at(10, 50), until: at(11, 10) }], at(11), at(12))).toBe(10 * MIN);
  });
  it('repair alert pauses; the supervisor fix resumes (T-09, BR-05)', () => {
    let s = start(at(10));
    s = reducer(s, { type: 'RAISE_ALERT', kind: 'repair', now: at(10, 10) });
    expect(s.shift.pause).toMatchObject({ reason: 'repair' });
    s = reducer(s, { type: 'SUPERVISOR_FIXED', now: at(10, 40) });
    expect(s.shift.pause).toBeNull();
    expect(slotWorkedMs(s.shift.slots[0], s.shift.pauses, at(11))).toBe(30 * MIN);
  });
  it('needle change alerts without pausing', () => {
    const s = reducer(start(at(10)), { type: 'RAISE_ALERT', kind: 'needle', now: at(10, 5) });
    expect(s.shift.pause).toBeNull();
  });
});

describe('line validation (T-11, T-12): any towel, any stitch', () => {
  it('accepts every stitch size on every item, including 0 pieces', () => {
    for (const item of job.items) for (const st of ['1/4', '1/2', '3/4']) {
      expect(validateLine({ itemId: item.id, stitch: st, colour: item.colours[0], qty: '0' }, job)).toEqual({});
    }
  });
  it('rejects a missing item or stitch, wrong colour and bad quantities', () => {
    expect(validateLine({ qty: '' }, job)).toMatchObject({ itemId: 'chooseItem', stitch: 'chooseStitch', qty: 'enterQty' });
    expect(validateLine({ itemId: 'i3', stitch: '1/4', colour: 'Navy', qty: '5' }, job)).toMatchObject({ colour: 'chooseColour' });
    expect(validateLine({ itemId: 'i1', stitch: '1/2', colour: 'White', qty: '2.5' }, job)).toMatchObject({ qty: 'wholeNumber' });
    expect(validateLine({ itemId: 'i1', stitch: '1/2', colour: 'White', qty: '5000' }, job)).toMatchObject({ qty: 'tooMany' });
  });
  it('each item has its own rate for each stitch size (22 Dec 2026); older orders keep one set', () => {
    const of = (j, id) => ['1/4', '1/2', '3/4'].map((s) => rateFor(j, s, id));
    expect(of(job, 'i1')).toEqual([30, 80, 100]);
    expect(of(job, 'i3')).toEqual([20, 60, 80]);
    const old = { stitchRates: [{ stitch: '1/2', ratePaise: 75 }], items: [{ id: 'x1', colours: ['White'] }] };
    expect(rateFor(old, '1/2', 'x1')).toBe(75);
    expect(validateLine({ itemId: 'x1', stitch: '1/4', colour: 'White', qty: '5' }, old)).toEqual({ stitch: 'chooseStitch' });
  });
});

describe('BR-07 (proposed): balance warning', () => {
  it('warns only when the entry exceeds what is left in the bill', () => {
    expect(balanceWarning({ quantity: 1200 }, 1150, 50)).toBeNull();
    expect(balanceWarning({ quantity: 1200 }, 1150, 51)).toEqual({ remaining: 50 });
  });
});

describe('entry, end of shift and earnings', () => {
  it('BR-04: a finished slot stays due until entered, while the next slot runs', () => {
    let s = reducer(start(at(9, 40)), { type: 'TICK', now: at(10, 5) });
    const due = dueSlots(s.shift)[0];
    s = reducer(s, { type: 'SUBMIT_SLOT', slotId: due.id, lines: [line('i1', '1/2', 12)], now: at(10, 6) });
    expect(dueSlots(s.shift)).toHaveLength(0);
    expect(runningSlot(s.shift)).toBeTruthy();
  });

  it('ending early makes a part slot; the shift closes once everything is entered (T-10)', () => {
    let s = start(at(15, 10));
    s = run(s, { type: 'TICK', now: at(16) }, { type: 'END_SHIFT', now: at(16, 25) });
    expect(dueSlots(s.shift)).toHaveLength(2);
    expect(s.shift.slots[1]).toMatchObject({ partial: true, closedAt: at(16, 25) });
    expect(s.shift.endedAt).toBeNull();
    for (const d of dueSlots(s.shift)) s = reducer(s, { type: 'SUBMIT_SLOT', slotId: d.id, lines: [line('i3', '1/4', 20, 'Grey')], now: at(16, 30) });
    expect(s.shift.endedAt).toBe(at(16, 25));
    expect(shiftHours(s.shift, at(20)).totalMs).toBe(75 * MIN);
  });

  it('only approved pieces earn, at the rate of the stitch entered', () => {
    let s = run(start(at(9)), { type: 'END_SHIFT', now: at(9, 30) });
    s = reducer(s, { type: 'SUBMIT_SLOT', slotId: s.shift.slots[0].id, lines: [line('i1', '3/4', 50), line('i2', '1/4', 10)], now: at(9, 31) });
    expect(earningsPaise(s.shift.slots)).toBe(0);
    s = reducer(s, { type: 'SUPERVISOR_REVIEW', now: at(10) });
    const [a, b] = s.shift.slots[0].lines;
    expect(earningsPaise(s.shift.slots)).toBe(a.approved * 100 + b.approved * 25);
    expect(todaysTotals(s.shift.slots)).toMatchObject({ stitched: 60, net: 60 - a.returned - b.returned });
  });
});

describe('demo clock and formatting', () => {
  it('runs simulated time faster from an anchor', () => {
    expect(clockNow({ simAt: at(9, 38), realAt: 1000, speed: 60 }, 1000 + MIN)).toBe(at(10, 38));
    expect(clockNow(null, 5)).toBe(5);
  });
  it('formats the countdown', () => {
    expect(formatClock(59 * MIN + 5000)).toBe('59:05');
    expect(HOUR_MS).toBe(60 * MIN);
  });
});

describe('timeline hour states', () => {
  const t = (h, m = 0) => new Date(2026, 11, 15, h, m).getTime();
  const slot = (status, a, b) => ({ status, startsAt: t(a), endsAt: t(b), closedAt: status === 'running' ? null : t(b) });
  const shift = (pause = null, pauses = []) => ({ pause, pauses });
  it('names each state', () => {
    expect(hourState(slot('submitted', 9, 10), shift(), t(11))).toBe('done');
    expect(hourState(slot('due', 9, 10), shift(), t(11))).toBe('missed');
    expect(hourState(slot('running', 10, 11), shift(), t(10, 30))).toBe('current');
    expect(hourState(slot('running', 10, 11), shift({ since: t(10, 20), reason: 'break' }), t(10, 30))).toBe('paused');
    expect(hourState(null, shift(), t(10))).toBeNull();
  });
  it('marks hours hit by a repair, not by a break', () => {
    const rep = shift(null, [{ since: t(9, 20), until: t(9, 40), reason: 'repair' }, { since: t(10, 10), until: t(10, 20), reason: 'break' }]);
    expect(repairHit(slot('submitted', 9, 10), rep, t(11))).toBe(true);
    expect(repairHit(slot('submitted', 10, 11), rep, t(11))).toBe(false);
    expect(repairHit(slot('running', 11, 12), shift({ since: t(11, 5), reason: 'repair' }), t(11, 10))).toBe(true);
  });
});

describe('hour labels and daily maintenance counts (20 Dec 2026)', () => {
  it('every hour label carries am/pm', async () => {
    const { hourRange, hourShort } = await import('./rules.js');
    expect([9, 11, 12, 13, 17].map(hourRange)).toEqual(['9–10 am', '11 am–12 pm', '12–1 pm', '1–2 pm', '5–6 pm']);
    expect([9, 12, 13, 0].map(hourShort)).toEqual(['9 am', '12 pm', '1 pm', '12 am']);
    const { rangeLines } = await import('./rules.js');
    expect([9, 11, 23, 0, 21].map(rangeLines)).toEqual([['9–10', 'am'], ['11–12', 'am'], ['11–12', 'pm'], ['12–1', 'am'], ['9–10', 'pm']]);
  });
  it("today's thread, oil and needle logs are added up per kind", async () => {
    const { maintToday } = await import('./rules.js');
    const shift = { slots: [
      { maint: [{ kind: 'thread', amount: 0.25 }, { kind: 'oil', amount: 20, unit: 'ml' }] },
      { maint: [{ kind: 'thread', amount: 0.5 }, { kind: 'needle', amount: 1 }, { kind: 'oil', amount: 25, unit: 'ml' }] },
    ] };
    expect(maintToday(shift)).toEqual({ thread: { times: 2, amount: 0.75 }, bobbin: { times: 0, amount: 0 }, oil: { times: 2, amount: 45 }, needle: { times: 1, amount: 1 } });
    expect(maintToday(null).thread).toEqual({ times: 0, amount: 0 });
  });
});
