import { describe, it, expect, afterEach } from 'vitest';
import { shiftOnDay, setLiveStore } from './shared/settings.js';
import { setOvertimeLimit } from './admin/settingsRules.js';
import { emptyStore } from './admin/rules.js';
import { reducer } from './tailor/state.js';

const DAY = new Date(2026, 11, 28).getTime();
const at = (h, d = 0) => new Date(2026, 11, 28 + d, h).getTime();

describe('latest overtime time', () => {
  afterEach(() => setLiveStore({}));
  const limited = (v, when = at(10)) => setOvertimeLimit(emptyStore(), v, when, 'A01');
  const stop = (s, day = DAY) => shiftOnDay(day, 'D', s).otEnd;

  it('has no limit until one is set, then applies from that day, not before', () => {
    expect(stop(emptyStore())).toBe(at(7, 1));
    const s = limited(22);
    expect(stop(s)).toBe(at(22));
    expect(stop(s, at(0, -1))).toBe(at(7));
    expect(stop(limited(''))).toBe(at(7, 1));
  });

  it('allows no overtime, or past midnight, and refuses hours inside the shift', () => {
    expect(stop(limited(18))).toBe(at(18));
    expect(stop(limited(2))).toBe(at(2, 1));
    for (const bad of [15, 8, 24, 'x']) expect(() => limited(bad)).toThrow();
  });

  it('lets a tailor add hours only up to the limit', () => {
    setLiveStore(limited(20));
    let state = reducer({ alerts: [], shift: null }, { type: 'START_SHIFT', now: at(9) });
    state = reducer(state, { type: 'TICK', now: at(18) });
    const { otEnd } = shiftOnDay(DAY);
    const add = (s, now) => reducer(s, { type: 'ADD_OVERTIME', now, otEnd });
    state = add(state, at(19));
    expect(state.shift.slots.filter((x) => x.overtime)).toHaveLength(1);
    state = reducer(state, { type: 'TICK', now: at(20) });
    expect(add(state, at(20)).shift.slots.filter((x) => x.overtime)).toHaveLength(1);
  });
});
