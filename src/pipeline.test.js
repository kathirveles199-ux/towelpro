// Hand-offs between tailor, supervisor and admin (docs/cross-model-testing.md, H3 to H5, H7, H12).
// These run the real tailor reducer, the supervisor's rules and the admin's data together, on sample data only.
import { describe, it, expect } from 'vitest';
import { reducer, initialState } from './tailor/state.js';
import { earningsPaise, todaysTotals, rateFor } from './tailor/rules.js';
import { buildFloor, liveTailor, emptyOverlay, approveBatch, fixAlert, pendingLines, openAlerts } from './supervisor/floor.js';
import { SAMPLE_JOB_ORDERS, withoutPrices } from './shared/adminData.js';
import { roster } from './shared/settings.js';

const JOB = SAMPLE_JOB_ORDERS[0];
const at = (h, m = 0) => new Date(2026, 11, 23, h, m).getTime();
const DAY = { startHour: 9, endHour: 18 };
const me = roster().find((t) => t.id === 'T07');

// T07 starts at 10:05, works to 11:00 and enters 40 pieces of item 1 at stitch 1/2.
function entered() {
  let s = reducer({ ...initialState, tailorId: 'T07' }, { type: 'START_SHIFT', now: at(10, 5), schedule: DAY, shiftId: 'D' });
  s = reducer(s, { type: 'TICK', now: at(11, 1) });
  const slot = s.shift.slots.find((x) => x.status === 'due');
  const line = { itemId: 'i1', stitch: '1/2', colour: 'Navy', qty: 40, billNo: JOB.billNo, ratePaise: rateFor(JOB, '1/2', 'i1') };
  return { s: reducer(s, { type: 'SUBMIT_SLOT', now: at(11, 2), slotId: slot.id, lines: [line] }), slot };
}

describe('H3: tailor enters, supervisor approves, tailor is paid', () => {
  it('shows the entry to the supervisor, and the approval comes back as pay on approved pieces only', () => {
    const { s } = entered();
    const floor = buildFloor(at(11, 5), emptyOverlay(), s, [JOB]);
    const t = floor.find((x) => x.id === 'T07');
    const pending = pendingLines(t);
    expect(pending.map((l) => l.qty)).toEqual([40]);

    // before approval the tailor earns nothing yet
    expect(earningsPaise(s.shift.slots)).toBe(0);

    const overlay = approveBatch(emptyOverlay(), [{ lineId: pending[0].id, qty: 40, returned: '3' }], at(11, 10), 'S01');
    const back = reducer(s, { type: 'APPLY_SUPERVISOR', now: at(11, 11), overlay });
    expect(todaysTotals(back.shift.slots)).toMatchObject({ stitched: 40, approved: 37, returned: 3, net: 37 });
    expect(earningsPaise(back.shift.slots)).toBe(37 * rateFor(JOB, '1/2', 'i1'));
    // the supervisor's own view agrees with the tailor's
    expect(pendingLines(buildFloor(at(11, 12), overlay, back, [JOB]).find((x) => x.id === 'T07'))).toHaveLength(0);
  });

  it('applying the same approval twice changes nothing (a double tap)', () => {
    const { s } = entered();
    const line = s.shift.slots.flatMap((x) => x.lines)[0];
    const overlay = approveBatch(emptyOverlay(), [{ lineId: line.id, qty: 40, returned: '0' }], at(11, 10), 'S01');
    const once = reducer(s, { type: 'APPLY_SUPERVISOR', now: at(11, 11), overlay });
    const twice = reducer(once, { type: 'APPLY_SUPERVISOR', now: at(11, 12), overlay });
    expect(todaysTotals(twice.shift.slots)).toEqual(todaysTotals(once.shift.slots));
  });
});

describe('H4: a rate changed after entry does not change what was already entered', () => {
  it('keeps the rate saved with the line', () => {
    const { s } = entered();
    const line = s.shift.slots.flatMap((x) => x.lines)[0];
    const before = line.ratePaise;
    const raised = { ...JOB, items: JOB.items.map((i) => (i.id === 'i1' ? { ...i, rates: { ...i.rates, '1/2': before + 1000 } } : i)) };
    expect(rateFor(raised, '1/2', 'i1')).toBe(before + 1000);
    const overlay = approveBatch(emptyOverlay(), [{ lineId: line.id, qty: 40, returned: '0' }], at(11, 10), 'S01');
    const back = reducer(s, { type: 'APPLY_SUPERVISOR', now: at(11, 11), overlay });
    expect(earningsPaise(back.shift.slots)).toBe(40 * before);
  });
});

describe('H5: repair alert goes to the supervisor and back', () => {
  it('shows an open repair, and the supervisor fixing it resumes the tailor', () => {
    let s = reducer({ ...initialState, tailorId: 'T07' }, { type: 'START_SHIFT', now: at(10, 5), schedule: DAY, shiftId: 'D' });
    s = reducer(s, { type: 'RAISE_ALERT', now: at(10, 20), kind: 'repair' });
    expect(s.shift.pause?.reason).toBe('repair');
    const floor = buildFloor(at(10, 25), emptyOverlay(), s, [JOB]);
    const mine = openAlerts(floor).filter((a) => a.tailorId === 'T07');
    expect(mine).toHaveLength(1);
    expect(floor.find((x) => x.id === 'T07').status).toBe('repair');

    const overlay = fixAlert(emptyOverlay(), mine[0].id, at(10, 40), 'S01');
    expect(openAlerts(buildFloor(at(10, 41), overlay, s, [JOB])).filter((a) => a.tailorId === 'T07')).toHaveLength(0);
    const back = reducer(s, { type: 'APPLY_SUPERVISOR', now: at(10, 41), overlay });
    expect(back.shift.pause).toBeNull();
    expect(back.alerts.every((a) => a.status === 'closed')).toBe(true);
  });
});

describe('H7: overtime after the shift, never past the limit', () => {
  it('offers overtime after 6 pm and refuses it once the limit has passed', () => {
    let s = reducer({ ...initialState, tailorId: 'T07' }, { type: 'START_SHIFT', now: at(17, 5), schedule: DAY, shiftId: 'D' });
    s = reducer(s, { type: 'TICK', now: at(18, 1) });
    expect(s.shift.afterHours).toBe(true);
    const ok = reducer(s, { type: 'ADD_OVERTIME', now: at(18, 2) });
    expect(ok.shift.slots.some((x) => x.overtime)).toBe(true);
    const late = reducer(s, { type: 'ADD_OVERTIME', now: at(18, 2), otEnd: at(18, 1) });
    expect(late.shift.slots.some((x) => x.overtime)).toBe(false);
  });
});

describe('H12: customer prices stay with the admin', () => {
  it('strips them from every order the supervisor and tailor screens receive', () => {
    const priced = { ...JOB, items: JOB.items.map((i) => ({ ...i, customerPrices: { '1/4': 100, '1/2': 200, '3/4': 300 }, customerPricePaise: 200 })) };
    const data = withoutPrices({ jobs: [priced], activeJobs: [priced] });
    const text = JSON.stringify(data);
    expect(text).not.toContain('customerPrices');
    expect(text).not.toContain('customerPricePaise');
    expect(data.jobs[0].items[0].rates).toEqual(priced.items[0].rates); // tailor rates are kept
  });
});
