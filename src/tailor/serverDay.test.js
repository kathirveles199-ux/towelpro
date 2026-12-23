import { describe, it, expect } from 'vitest';
import { callFor } from './serverDay.js';
import { reducer, initialState } from './state.js';

describe('the tailor screen with the server', () => {
  it('sends pieces without a rate or a time, and a needle only as an alert', () => {
    const [url, body] = callFor({ type: 'SUBMIT_SLOT', slotId: 'SL-1', lines: [{ billNo: '1', itemId: '1-1', stitch: '1/2', colour: 'White', qty: '12', ratePaise: 80 }] });
    expect(url).toBe('/api/my/slots/SL-1/entry');
    expect(body).toEqual({ lines: [{ billNo: '1', itemId: '1-1', stitch: '1/2', colour: 'White', qty: 12 }] });
    expect(callFor({ type: 'LOG_MAINT', kind: 'needle', amount: 1 })).toBeNull();
    expect(callFor({ type: 'RAISE_ALERT', kind: 'needle' })).toEqual(['/api/my/alerts', { kind: 'needle' }]);
  });

  it('shows the server day and says when the machine changed', () => {
    const me = { id: 'T07', name: 'Geetha', machine: 'M07' };
    const day = { type: 'SERVER', me, shift: null, alerts: [], skew: 5, now: 1000 };
    const first = reducer({ ...initialState, tailorId: 'T07' }, { ...day, machine: 'M07' });
    expect(first.machineNotice).toBeFalsy();
    expect(reducer(first, { ...day, machine: 'M09' }).machineNotice).toEqual({ from: 'M07', to: 'M09', at: 1000 });
  });

  it('waits while the machine moved to is under repair', () => {
    const start = reducer({ ...initialState, tailorId: 'T12' }, { type: 'START_SHIFT', now: new Date(2026, 11, 28, 10, 0).getTime() });
    const move = { type: 'APPLY_SUPERVISOR', overlay: {}, homeMachine: 'M12', now: new Date(2026, 11, 28, 10, 20).getTime() };
    const waiting = reducer(start, { ...move, machine: 'M07', broken: true });
    expect(waiting.shift.pause).toMatchObject({ reason: 'repair' });
    expect(reducer(waiting, { ...move, machine: 'M07', broken: false }).shift.pause).toBeNull();
  });
});
