import { describe, it, expect } from 'vitest';
import {
  HOUR_MS, hourElapsed, isHourDue, canStartNextHour, validateLine, balanceWarning,
  todaysTotals, earningsPaise, shiftHours, formatClock,
} from './rules.js';
import { reducer, initialState } from './state.js';
import { ACTIVE_JOB_ORDER } from './sampleData.js';

const items = ACTIVE_JOB_ORDER.items;
const T0 = Date.UTC(2026, 11, 15, 3, 30); // 09:00 IST

describe('hour timer (T-05, T-08, BR-15)', () => {
  it('counts only active time while running', () => {
    const h = { status: 'running', resumedAt: T0, activeMs: 10 * 60000 };
    expect(hourElapsed(h, T0 + 5 * 60000)).toBe(15 * 60000);
  });
  it('does not count time while paused', () => {
    const h = { status: 'paused', resumedAt: null, activeMs: 20 * 60000 };
    expect(hourElapsed(h, T0 + 99 * 60000)).toBe(20 * 60000);
  });
  it('is due once a full hour of active time is reached', () => {
    const h = { status: 'running', resumedAt: T0, activeMs: 0 };
    expect(isHourDue(h, T0 + HOUR_MS - 1)).toBe(false);
    expect(isHourDue(h, T0 + HOUR_MS)).toBe(true);
  });
});

describe('BR-04: must enter pieces before the next hour', () => {
  it('blocks while the current hour is not submitted', () => {
    expect(canStartNextHour({ hours: [{ status: 'due' }] })).toBe(false);
    expect(canStartNextHour({ hours: [{ status: 'submitted' }] })).toBe(true);
  });
});

describe('line validation (T-11, T-12)', () => {
  it('accepts a complete line, including 0 pieces', () => {
    expect(validateLine({ itemId: 'i1', colour: 'White', qty: '0' }, items)).toEqual({});
  });
  it('rejects missing item, wrong colour, and bad quantities', () => {
    expect(validateLine({ itemId: undefined, colour: '', qty: '' }, items)).toMatchObject({ itemId: 'chooseItem', qty: 'enterQty' });
    expect(validateLine({ itemId: 'i3', colour: 'Navy', qty: '5' }, items)).toMatchObject({ colour: 'chooseColour' });
    expect(validateLine({ itemId: 'i1', colour: 'White', qty: '2.5' }, items)).toMatchObject({ qty: 'wholeNumber' });
    expect(validateLine({ itemId: 'i1', colour: 'White', qty: '5000' }, items)).toMatchObject({ qty: 'tooMany' });
  });
});

describe('BR-07 (proposed): balance warning', () => {
  it('warns only when the entry exceeds what is left in the bill', () => {
    const item = { quantity: 1200 };
    expect(balanceWarning(item, 1150, 50)).toBeNull();
    expect(balanceWarning(item, 1150, 51)).toEqual({ remaining: 50 });
  });
});

describe('totals and earnings (T-15, BR-01, BR-02)', () => {
  const hours = [
    { lines: [{ qty: 40, approved: 38, returned: 2, ratePaise: 80 }, { qty: 10, approved: null, returned: null, ratePaise: 100 }] },
    { lines: [{ qty: 25, approved: 25, returned: 0, ratePaise: 30 }] },
  ];
  it('net = stitched − returned', () => {
    expect(todaysTotals(hours)).toEqual({ stitched: 75, approved: 63, returned: 2, net: 73, awaiting: 10 });
  });
  it('earnings use approved pieces × the rate captured on each line', () => {
    expect(earningsPaise(hours)).toBe(38 * 80 + 25 * 30);
  });
});

describe('shift hours (BR-15)', () => {
  it('working hours exclude pauses; total runs from start to end', () => {
    const shift = { startedAt: T0, endedAt: T0 + 3 * HOUR_MS, hours: [
      { status: 'submitted', activeMs: HOUR_MS }, { status: 'submitted', activeMs: 90 * 60000 / 1.5 },
    ] };
    const r = shiftHours(shift, T0 + 5 * HOUR_MS);
    expect(r.totalMs).toBe(3 * HOUR_MS);
    expect(r.workingMs).toBe(2 * HOUR_MS);
  });
  it('formats the clock', () => {
    expect(formatClock(59 * 60000 + 5000)).toBe('59:05');
  });
});

describe('workflow through the reducer', () => {
  const start = (s) => reducer(s, { type: 'START_SHIFT', date: '2026-12-15', now: T0 });

  it('runs an hour, pauses for a break, becomes due, and starts hour 2 only after saving', () => {
    let s = start({ ...initialState, tailorId: 'T07' });
    s = reducer(s, { type: 'PAUSE', reason: 'break', now: T0 + 30 * 60000 });
    s = reducer(s, { type: 'RESUME', now: T0 + 45 * 60000 });
    s = reducer(s, { type: 'TICK', now: T0 + 70 * 60000 });
    expect(s.shift.hours[0].status).toBe('running'); // 55 active minutes so far
    s = reducer(s, { type: 'TICK', now: T0 + 75 * 60000 });
    expect(s.shift.hours[0].status).toBe('due');
    expect(s.shift.hours).toHaveLength(1);
    s = reducer(s, { type: 'SUBMIT_HOUR', lines: [{ itemId: 'i1', colour: 'White', qty: '40', ratePaise: 80 }], now: T0 + 76 * 60000 });
    expect(s.shift.hours).toHaveLength(2);
    expect(s.shift.hours[1].status).toBe('running');
    expect(s.shift.pauses).toHaveLength(1);
  });

  it('repair alert pauses the timer; supervisor fix resumes it (T-09, BR-05)', () => {
    let s = start({ ...initialState });
    s = reducer(s, { type: 'RAISE_ALERT', kind: 'repair', now: T0 + 10 * 60000 });
    expect(s.shift.hours[0].status).toBe('paused');
    expect(s.alerts[0]).toMatchObject({ kind: 'repair', status: 'open' });
    s = reducer(s, { type: 'SUPERVISOR_FIXED', now: T0 + 40 * 60000 });
    expect(s.shift.hours[0].status).toBe('running');
    expect(hourElapsed(s.shift.hours[0], T0 + 50 * 60000)).toBe(20 * 60000);
  });

  it('needle change alerts without pausing', () => {
    let s = start({ ...initialState });
    s = reducer(s, { type: 'RAISE_ALERT', kind: 'needle', now: T0 + 5 * 60000 });
    expect(s.shift.hours[0].status).toBe('running');
  });

  it('ending the shift makes the part-hour due and closes the shift on save (T-10)', () => {
    let s = start({ ...initialState });
    s = reducer(s, { type: 'END_SHIFT', now: T0 + 20 * 60000 });
    expect(s.shift.hours[0]).toMatchObject({ status: 'due', partial: true, activeMs: 20 * 60000 });
    s = reducer(s, { type: 'SUBMIT_HOUR', lines: [{ itemId: 'i3', colour: 'Grey', qty: '12', ratePaise: 30 }], now: T0 + 21 * 60000 });
    expect(s.shift.endedAt).toBe(T0 + 21 * 60000);
    expect(s.shift.hours).toHaveLength(1);
  });

  it('only approved pieces earn after supervisor review', () => {
    let s = start({ ...initialState });
    s = reducer(s, { type: 'END_SHIFT', now: T0 + HOUR_MS / 2 });
    s = reducer(s, { type: 'SUBMIT_HOUR', lines: [{ itemId: 'i1', colour: 'Navy', qty: '50', ratePaise: 80 }], now: T0 + HOUR_MS / 2 });
    expect(earningsPaise(s.shift.hours)).toBe(0);
    s = reducer(s, { type: 'SUPERVISOR_REVIEW', now: T0 + HOUR_MS });
    const t = todaysTotals(s.shift.hours);
    expect(t.approved + t.returned).toBe(50);
    expect(earningsPaise(s.shift.hours)).toBe(t.approved * 80);
  });
});
