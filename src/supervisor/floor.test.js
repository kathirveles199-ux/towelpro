import { describe, it, expect } from 'vitest';
import {
  ROSTER, sampleTailor, liveTailor, buildFloor, floorStats, tailorTotals, piecesByHour, openAlerts,
  pendingLines, validateReturn, approveBatch, fixAlert, emptyOverlay, changeMachine, movesFor,
} from './floor.js';
import { reducer, initialState } from '../tailor/state.js';
import { rateFor, atHour } from '../tailor/rules.js';
import { ACTIVE_JOB_ORDER as job } from '../tailor/sampleData.js';

const at = (h, m = 0) => new Date(2026, 11, 15, h, m).getTime();

describe('sample floor', () => {
  it('has 20 tailors on 20 machines, matching the tailor-mode demo accounts', () => {
    expect(ROSTER).toHaveLength(20);
    expect(ROSTER[6]).toMatchObject({ id: 'T07', name: 'Geetha', machine: 'M07' });
    expect(ROSTER[11]).toMatchObject({ id: 'T12', name: 'Murugan', machine: 'M12' });
  });

  it('is the same every time for the same moment, and earlier hours do not change later', () => {
    const a = sampleTailor(ROSTER[0], at(13, 10));
    expect(sampleTailor(ROSTER[0], at(13, 10))).toEqual(a);
    const later = sampleTailor(ROSTER[0], at(15, 30));
    expect(later.slots[1].lines.map((l) => l.qty)).toEqual(a.slots[1].lines.map((l) => l.qty));
  });

  it('only finished slots have pieces; the last two hours wait for approval', () => {
    const t = sampleTailor(ROSTER[1], at(13, 10));
    expect(t.slots.at(-1)).toMatchObject({ status: 'running', lines: [] });
    const old = t.slots.find((s) => s.endsAt <= at(11));
    const recent = t.slots.find((s) => s.endsAt === at(13));
    expect(old.lines.every((l) => l.approved != null)).toBe(true);
    expect(recent.lines.every((l) => l.approved == null)).toBe(true);
  });

  it('every sample line uses a real job order item, stitch and rate', () => {
    const t = sampleTailor(ROSTER[2], at(17, 30));
    for (const l of t.slots.flatMap((s) => s.lines)) {
      const item = job.items.find((i) => i.id === l.itemId);
      expect(item).toBeTruthy();
      expect(item.colours).toContain(l.colour);
      expect(l.ratePaise).toBe(rateFor(job, l.stitch, l.itemId));
    }
  });

  it('two machines break down: dashboard shows 18 running, 2 under repair (S-01, S-02)', () => {
    const stats = floorStats(buildFloor(at(12, 0)));
    expect(stats.present).toBe(20);
    expect(stats.underRepair).toBe(2);
    expect(stats.machinesRunning).toBe(18);
    expect(openAlerts(buildFloor(at(12, 0))).map((a) => a.machine)).toEqual(['M04', 'M15']);
  });

  it('nobody is present before the day starts', () => {
    expect(floorStats(buildFloor(at(8, 0))).present).toBe(0);
  });

  it('pieces by hour add up to the floor total', () => {
    const floor = buildFloor(at(16, 30));
    const byHour = piecesByHour(floor, at(16, 30)).reduce((a, h) => a + h.qty, 0);
    expect(byHour).toBe(floorStats(floor).submitted);
  });
});

describe('batch approval (BR-08, BR-09)', () => {
  it('rejects returns that are blank, negative, fractional or more than stitched', () => {
    expect(validateReturn('', 10)).toBe('enterReturned');
    expect(validateReturn('-1', 10)).toBe('wholeNumber');
    expect(validateReturn('1.5', 10)).toBe('wholeNumber');
    expect(validateReturn('11', 10)).toBe('moreThanStitched');
    expect(validateReturn('0', 10)).toBeNull();
  });

  it('approving a batch records approved = stitched − returned per line', () => {
    const floor = buildFloor(at(13, 10));
    const t = floor[2];
    const pending = pendingLines(t);
    expect(pending.length).toBeGreaterThan(0);
    const entries = pending.map((l, i) => ({ lineId: l.id, qty: l.qty, returned: String(i === 0 ? 2 : 0) }));
    const overlay = approveBatch(emptyOverlay(), entries, at(13, 15), 'S01');
    const after = buildFloor(at(13, 15), overlay)[2];
    expect(pendingLines(after)).toHaveLength(0);
    const totals = tailorTotals(after);
    expect(totals.approved + totals.returned).toBe(totals.submitted);
    expect(overlay.approvals[pending[0].id]).toMatchObject({ approved: pending[0].qty - 2, returned: 2, by: 'S01' });
  });

  it('refuses to save a batch with an invalid return', () => {
    expect(() => approveBatch(emptyOverlay(), [{ lineId: 'x', qty: 5, returned: '9' }], 0, 'S01')).toThrow();
  });

  it('a slot filter shows one clock hour', () => {
    const t = buildFloor(at(13, 10))[0];
    const tenToEleven = tailorTotals(t, 10);
    const slot = t.slots.find((s) => s.endsAt === at(11));
    expect(tenToEleven.submitted).toBe(slot.lines.reduce((a, l) => a + l.qty, 0));
  });
});

describe('link with tailor mode', () => {
  const line = (itemId, stitch, qty) => ({ itemId, stitch, colour: 'White', qty: String(qty), ratePaise: rateFor(job, stitch, itemId) });

  function tailorDay() {
    let s = reducer({ ...initialState, tailorId: 'T07' }, { type: 'START_SHIFT', now: at(9, 40) });
    s = reducer(s, { type: 'TICK', now: at(10) });
    s = reducer(s, { type: 'SUBMIT_SLOT', slotId: s.shift.slots[0].id, lines: [line('i1', '1/2', 15)], now: at(10, 1) });
    return reducer(s, { type: 'RAISE_ALERT', kind: 'repair', now: at(10, 20) });
  }

  it("the live tailor replaces the sample one and shows their pieces and repair alert", () => {
    const s = tailorDay();
    const floor = buildFloor(at(10, 25), emptyOverlay(), s);
    const geetha = floor.find((t) => t.id === 'T07');
    expect(geetha).toMatchObject({ live: true, status: 'repair' });
    expect(tailorTotals(geetha).pending).toBe(15);
    expect(openAlerts(floor).some((a) => a.tailorId === 'T07' && a.kind === 'repair')).toBe(true);
  });

  it("the supervisor's approval and repair fix reach the tailor, and work resumes", () => {
    let s = tailorDay();
    const geetha = liveTailor(ROSTER[6], s);
    let overlay = approveBatch(emptyOverlay(), pendingLines(geetha).map((l) => ({ lineId: l.id, qty: l.qty, returned: '1' })), at(10, 30), 'S01');
    overlay = fixAlert(overlay, s.alerts[0].id, at(10, 40), 'S01');
    s = reducer(s, { type: 'APPLY_SUPERVISOR', overlay, now: at(10, 41) });
    expect(s.shift.slots[0].lines[0]).toMatchObject({ approved: 14, returned: 1 });
    expect(s.alerts[0].status).toBe('closed');
    expect(s.shift.pause).toBeNull();
  });

  it('applying the same decisions twice changes nothing', () => {
    const s = tailorDay();
    const overlay = fixAlert(emptyOverlay(), s.alerts[0].id, at(10, 40), 'S01');
    const once = reducer(s, { type: 'APPLY_SUPERVISOR', overlay, now: at(10, 41) });
    expect(reducer(once, { type: 'APPLY_SUPERVISOR', overlay, now: at(10, 42) })).toBe(once);
  });
});

describe('machine change during a repair (swap)', () => {
  const byId = (floor, id) => floor.find((t) => t.id === id);
  const hour10 = (t) => tailorTotals(t, 10).submitted;

  it('swaps the two tailors; the repair stays with the broken machine', () => {
    const before = buildFloor(at(10, 30));
    expect(byId(before, 'T04')).toMatchObject({ machine: 'M04', status: 'repair' });
    const overlay = changeMachine(emptyOverlay(), before, 'T04', 'M09', at(10, 30), 'S01');
    const after = buildFloor(at(10, 31), overlay);
    expect(byId(after, 'T04')).toMatchObject({ machine: 'M09', homeMachine: 'M04', status: 'working' });
    expect(byId(after, 'T09')).toMatchObject({ machine: 'M04', status: 'repair' });
    const alert = openAlerts(after).find((a) => a.kind === 'repair' && a.machine === 'M04');
    expect(alert).toMatchObject({ tailorId: 'T09', tailorName: 'Anitha', raisedByName: 'Ramesh', moved: true });
    expect(floorStats(after).underRepair).toBe(1);
    expect(movesFor(overlay, 'T04', at(11))[0]).toMatchObject({ from: 'M04', to: 'M09', other: 'T09' });
  });

  it('charges lost time to whoever was on the broken machine', () => {
    const before = buildFloor(at(10, 30));
    const overlay = changeMachine(emptyOverlay(), before, 'T04', 'M09', at(10, 30), 'S01');
    const plain = buildFloor(at(12), emptyOverlay());
    const moved = buildFloor(at(12), overlay);
    expect(hour10(byId(moved, 'T04'))).toBeGreaterThan(hour10(byId(plain, 'T04')));
    expect(hour10(byId(moved, 'T09'))).toBeLessThan(hour10(byId(plain, 'T09')));
  });

  it('cannot move a tailor onto another broken machine or their own', () => {
    const floor = buildFloor(at(12));
    expect(() => changeMachine(emptyOverlay(), floor, 'T04', 'M15', at(12), 'S01')).toThrow();
    expect(() => changeMachine(emptyOverlay(), floor, 'T04', 'M04', at(12), 'S01')).toThrow();
  });

  it('once fixed, the machine runs again and nobody is waiting', () => {
    const before = buildFloor(at(10, 30));
    let overlay = changeMachine(emptyOverlay(), before, 'T04', 'M09', at(10, 30), 'S01');
    overlay = fixAlert(overlay, 'AL-T04-20261215-repair', at(10, 50), 'S01');
    const after = buildFloor(at(10, 55), overlay);
    expect(byId(after, 'T09').status).not.toBe('repair');
    expect(byId(after, 'T09').machine).toBe('M04');
  });
});

describe('overtime after 6 pm (client decision 21 Dec 2026: no night shift)', () => {
  it('the chart and hour filter count overtime hours, also past midnight', () => {
    const d = at(12, 0);
    const slot = (h, qty, overtime = true) => ({ overtime, startsAt: atHour(d, h), endsAt: atHour(d, h + 1), lines: [{ qty }] });
    const t = { shiftId: 'D', slots: [slot(17, 50, false), slot(19, 40), slot(24, 25)] }; // 5–6 pm, 7–8 pm, 12–1 am
    const hours = piecesByHour([t], atHour(d, 26), 'D');
    expect(hours.filter((h) => !h.ot)).toHaveLength(9);
    expect(hours.filter((h) => h.ot).map((h) => [h.hour, h.qty])).toEqual([[19, 40], [0, 25]]);
    expect(tailorTotals(t, { at: atHour(d, 24) }).submitted).toBe(25);
    expect(tailorTotals(t, 17).submitted).toBe(50);
  });
});
