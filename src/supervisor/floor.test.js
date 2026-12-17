import { describe, it, expect } from 'vitest';
import {
  ROSTER, sampleTailor, liveTailor, buildFloor, floorStats, tailorTotals, piecesByHour, openAlerts,
  pendingLines, validateReturn, approveBatch, fixAlert, emptyOverlay,
} from './floor.js';
import { reducer, initialState } from '../tailor/state.js';
import { rateFor } from '../tailor/rules.js';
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
      expect(l.ratePaise).toBe(rateFor(job, l.stitch));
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
    const byHour = piecesByHour(floor).reduce((a, h) => a + h.qty, 0);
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
  const line = (itemId, stitch, qty) => ({ itemId, stitch, colour: 'White', qty: String(qty), ratePaise: rateFor(job, stitch) });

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
