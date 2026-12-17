import { describe, it, expect } from 'vitest';
import { PATTERNS, STYLES, DESIGNS, tailorEventSounds } from './sounds.js';
import { reducer, initialState } from '../tailor/state.js';
import { rateFor } from '../tailor/rules.js';
import { ACTIVE_JOB_ORDER as job } from '../tailor/sampleData.js';

const at = (h, m = 0) => new Date(2026, 11, 15, h, m).getTime();
const line = { itemId: 'i1', stitch: '1/2', colour: 'White', qty: '30', ratePaise: rateFor(job, '1/2') };
const step = (s, a) => { const n = reducer(s, a); return [n, tailorEventSounds(s, n)]; };

describe('event sounds', () => {
  it('machine change plays its own sound and ends the repair wait', () => {
    let s = reducer({ ...initialState, tailorId: 'T07' }, { type: 'START_SHIFT', now: at(10) });
    s = reducer(s, { type: 'RAISE_ALERT', kind: 'repair', now: at(10, 10) });
    expect(s.shift.pause?.reason).toBe('repair');
    const same = reducer(s, { type: 'APPLY_SUPERVISOR', overlay: {}, machine: 'M07', homeMachine: 'M07', now: at(10, 12) });
    expect(same).toBe(s);
    const [n, snd] = step(s, { type: 'APPLY_SUPERVISOR', overlay: {}, machine: 'M03', homeMachine: 'M07', now: at(10, 15) });
    expect(snd[0]).toBe('machineChanged');
    expect(n.machine).toBe('M03');
    expect(n.shift.pause).toBeNull();
    expect(n.machineNotice).toMatchObject({ from: 'M07', to: 'M03' });
    expect(n.alerts[0]).toMatchObject({ status: 'open', leftMachine: true });
  });

  it('every event has its own, different sound', () => {
    const shapes = Object.values(PATTERNS).map((p) => JSON.stringify(p));
    expect(new Set(shapes).size).toBe(shapes.length);
    for (const pack of Object.values(DESIGNS)) {
      expect(Object.keys(pack).sort()).toEqual(Object.keys(PATTERNS).sort());
      const d = Object.values(pack).map((x) => JSON.stringify(x));
      expect(new Set(d).size).toBe(d.length);
    }
    expect(Object.keys(STYLES)).toEqual(['bell', 'glass', 'musicbox', 'temple', 'vibraphone', 'kalimba', 'marimba', 'steeldrum']);
  });

  it('plays the right sound for each tailor event', () => {
    let s = reducer({ ...initialState, tailorId: 'T07' }, { type: 'START_SHIFT', now: at(17, 30) });
    let snd;
    [s, snd] = step(s, { type: 'RAISE_ALERT', kind: 'repair', now: at(17, 31) }); expect(snd).toEqual(['repairSent']);
    [s, snd] = step(s, { type: 'SUPERVISOR_FIXED', now: at(17, 35) }); expect(snd).toEqual(['repairFixed']);
    [s, snd] = step(s, { type: 'RAISE_ALERT', kind: 'needle', now: at(17, 36) }); expect(snd).toEqual(['needleSent']);
    [s, snd] = step(s, { type: 'TICK', now: at(18) }); expect(snd).toEqual(['hourEnd', 'afterHours']);
    [s, snd] = step(s, { type: 'SUBMIT_SLOT', slotId: s.shift.slots[0].id, lines: [line], now: at(18, 1) }); expect(snd).toEqual(['saved']);
    [s, snd] = step(s, { type: 'SUPERVISOR_REVIEW', now: at(18, 2) }); expect(snd).toEqual(['returned']);
    [s, snd] = step(s, { type: 'END_SHIFT', now: at(18, 5) }); expect(snd).toEqual(['shiftEnded']);
  });

  it('a clean approval plays the approved sound; a part slot at end of shift does not chime', () => {
    let s = reducer({ ...initialState }, { type: 'START_SHIFT', now: at(10) });
    let snd;
    [s, snd] = step(s, { type: 'END_SHIFT', now: at(10, 20) }); expect(snd).toEqual([]);
    [s] = step(s, { type: 'SUBMIT_SLOT', slotId: s.shift.slots[0].id, lines: [{ ...line, qty: '10' }], now: at(10, 21) });
    [, snd] = step(s, { type: 'SUPERVISOR_REVIEW', now: at(10, 30) }); expect(snd).toEqual(['approved']);
  });
});
