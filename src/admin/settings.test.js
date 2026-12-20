import { describe, it, expect, afterEach } from 'vitest';
import { emptyStore } from './rules.js';
import {
  addListValue, removeListValue, validateListValue, addMachine, moveMachine, retireMachine, addColumn, removeColumn,
  assignMachine, nextMachineId, updateUser, validateUserEdit, resetPin, setActive, setShift, validateShift,
} from './settingsRules.js';
import { setLiveStore, roster, floorColumns, scheduleOn, signInCheck, people, lists } from '../shared/settings.js';
import { attendanceDay, setAttendance, validateCorrection } from '../shared/attendance.js';
import { buildFloor, emptyOverlay } from '../supervisor/floor.js';
import { atHour } from '../tailor/rules.js';

const NOW = new Date('2026-12-18T15:30:00').getTime();
const DAY = 24 * 3600000;
afterEach(() => setLiveStore({}));

describe('pick lists', () => {
  it('adds and removes values; no blanks or duplicates', () => {
    const s = addListValue(emptyStore(), 'colours', ' Peach ', NOW, 'A01');
    expect(lists(s).colours.at(-1)).toBe('Peach');
    expect(validateListValue(s, 'colours', 'peach')).toBe('alreadyListed');
    expect(validateListValue(s, 'colours', '  ')).toBe('required');
    expect(lists(removeListValue(s, 'colours', 'Peach', NOW, 'A01')).colours).not.toContain('Peach');
    expect(s.log.at(-1)).toMatchObject({ action: 'addListValue', by: 'A01' });
  });
});

describe('machines and floor layout', () => {
  it('adds a machine with the next number to a column and moves it', () => {
    let s = addMachine(emptyStore(), 2, NOW, 'A01');
    expect(floorColumns(s)[2].at(-1)).toBe('M21');
    expect(nextMachineId(s)).toBe('M22');
    s = moveMachine(s, 'M21', 'left', NOW, 'A01');
    expect(floorColumns(s)[1]).toContain('M21');
    s = moveMachine(s, 'M21', 'up', NOW, 'A01');
    expect(floorColumns(s)[1].indexOf('M21')).toBe(5);
  });
  it('a machine with a tailor cannot be retired; a free one can, and its number is not reused', () => {
    expect(() => retireMachine(emptyStore(), 'M05', NOW, 'A01')).toThrow();
    const s = retireMachine(addMachine(emptyStore(), 0, NOW, 'A01'), 'M21', NOW, 'A01');
    expect(floorColumns(s).flat()).not.toContain('M21');
    expect(nextMachineId(s)).toBe('M22');
  });
  it('columns: add, and remove only when empty', () => {
    const s = addColumn(emptyStore(), NOW, 'A01');
    expect(floorColumns(s)).toHaveLength(4);
    expect(floorColumns(removeColumn(s, 3, NOW, 'A01'))).toHaveLength(3);
    expect(() => removeColumn(s, 0, NOW, 'A01')).toThrow();
  });
  it('assigning a taken machine swaps the two tailors; the floor follows', () => {
    const s = assignMachine(emptyStore(), 'T01', 'M02', NOW, 'A01');
    const r = roster(s);
    expect(r.find((t) => t.id === 'T01').machine).toBe('M02');
    expect(r.find((t) => t.id === 'T02').machine).toBe('M01');
    setLiveStore(s);
    const floor = buildFloor(NOW, emptyOverlay(), null);
    expect(floor.find((t) => t.id === 'T01').machine).toBe('M02');
  });
});

describe('people', () => {
  it('edits details and salary, resets a PIN, deactivates and frees the machine', () => {
    let s = emptyStore();
    expect(validateUserEdit({ role: 'helper', joinedOn: '2020-01-01' }, { name: '', phone: '123', salary: '' })).toEqual({ name: 'required', phone: 'phoneFormat', salary: 'required' });
    expect(people(emptyStore()).find((p) => p.id === 'T01')).toMatchObject({ joinedOn: expect.stringMatching(/^20\d\d-\d\d-\d\d$/), designation: 'Senior tailor' });
    s = updateUser(s, 'S02', { name: 'Bhuvana R', phone: '+91 98765 11111', salary: '21000' }, NOW, 'A01');
    expect(people(s).find((p) => p.id === 'S02')).toMatchObject({ name: 'Bhuvana R', phone: '9876511111', salaryPaise: 2100000 });
    s = resetPin(s, 'T05', '2468', NOW, 'A01');
    expect(signInCheck('tailor', 't05', '2468', s)).toMatchObject({ id: 'T05', machine: 'M05' });
    expect(signInCheck('supervisor', 'S01', '5678', s)).toMatchObject({ id: 'S01' });
    s = setActive(s, 'T05', false, NOW, 'A01');
    expect(signInCheck('tailor', 'T05', '2468', s)).toBeNull();
    expect(roster(s).some((t) => t.id === 'T05')).toBe(false);
    setLiveStore(s);
    expect(buildFloor(NOW, emptyOverlay(), null)).toHaveLength(19);
  });
  it('a new tailor needs a machine before signing in, and shows no sample work', () => {
    const s0 = { ...emptyStore(), employees: [{ id: 'T21', name: 'Priya', role: 'tailor', pin: '1357', phone: '9876543210' }] };
    expect(signInCheck('tailor', 'T21', '1357', s0)).toEqual({ error: 'noMachine' });
    const s = assignMachine(addMachine(s0, 2, NOW, 'A01'), 'T21', 'M21', NOW, 'A01');
    expect(signInCheck('tailor', 'T21', '1357', s)).toMatchObject({ machine: 'M21' });
    setLiveStore(s);
    const t21 = buildFloor(NOW, emptyOverlay(), null).find((t) => t.id === 'T21');
    expect(t21).toMatchObject({ machine: 'M21', present: false, slots: [] });
  });
});

describe('shift timings', () => {
  it('validates and applies from the next day only', () => {
    expect(validateShift({ startHour: -1, endHour: 26 })).toEqual({ startHour: 'startRange', endHour: 'endRange' });
    expect(validateShift({ startHour: 12, endHour: 15 })).toEqual({ endHour: 'shiftLength' });
    expect(validateShift({ startHour: 21, endHour: 6 })).toEqual({}); // night shift across midnight, 9 h
    expect(validateShift({ startHour: 18, endHour: 10 })).toEqual({ endHour: 'shiftLength' }); // 16 h
    expect(validateShift({ startHour: 9, endHour: 13 })).toEqual({});
    const s = setShift(emptyStore(), { startHour: 8, endHour: 17 }, NOW, 'A01');
    expect(scheduleOn(NOW, s)).toEqual({ startHour: 9, endHour: 18 });
    expect(scheduleOn(NOW + DAY, s)).toEqual({ startHour: 8, endHour: 17 });
    expect(setShift(s, { startHour: 8, endHour: 17 }, NOW, 'A01')).toBe(s);
    setLiveStore(s);
    const tomorrowNoon = atHour(NOW + DAY, 12);
    const t = buildFloor(tomorrowNoon, emptyOverlay(), null)[0];
    expect(new Date(t.startedAt).getHours()).toBeLessThanOrEqual(8);
  });
});

describe('named shifts and night shifts (client decisions 20 Dec 2026)', () => {
  it('Day and Night by default; the owner edits, adds and removes shifts, timings from the next day', async () => {
    const { shiftList, shiftAt, shiftOnDay } = await import('../shared/settings.js');
    const { addShift, removeShift, updateUser } = await import('./settingsRules.js');
    const st = emptyStore();
    expect(shiftList(st).map((x) => `${x.name} ${x.startHour}-${x.endHour}`)).toEqual(['Day 9-18', 'Night 21-6']);
    const s1 = setShift(st, { name: 'Night', startHour: 20, endHour: 5 }, NOW, 'A01', 'N');
    expect(scheduleOn(NOW, s1, 'N')).toEqual({ startHour: 21, endHour: 6 }); // tonight unchanged
    expect(scheduleOn(NOW + DAY, s1, 'N')).toEqual({ startHour: 20, endHour: 5 });
    expect(scheduleOn(NOW + DAY, s1, 'D')).toEqual({ startHour: 9, endHour: 18 }); // Day untouched
    const s2 = addShift(s1, { name: 'Evening', startHour: 14, endHour: 22 }, NOW, 'A01');
    expect(shiftList(s2).map((x) => x.id)).toEqual(['D', 'N', 'S1']);
    expect(() => removeShift(s2, 'D', NOW, 'A01')).toThrow(); // tailors on it
    expect(shiftList(removeShift(s2, 'S1', NOW, 'A01')).map((x) => x.id)).toEqual(['D', 'N']);
    // A tailor moved to Night: their shift runs into the next morning and belongs to its start date.
    const s3 = updateUser(s2, 'T03', { name: 'Kavitha', phone: '', joinedOn: '2020-01-01', shiftId: 'N' }, NOW, 'A01');
    const occ = shiftAt(atHour(NOW + DAY, 2), 'N', s3); // 2 am tomorrow
    expect(new Date(occ.day).getDate()).toBe(new Date(NOW).getDate()); // tonight's shift, started today
    expect(occ.end - occ.start).toBe(9 * 3600000);
    expect(shiftOnDay(NOW, 'D', s3).otEnd).toBe(atHour(NOW + DAY, 7)); // overtime until 2 h before tomorrow's 9 am
    setLiveStore(s3);
    const night = buildFloor(atHour(NOW + DAY, 2), emptyOverlay(), null).find((t) => t.id === 'T03');
    expect(night.shiftId).toBe('N');
    expect(night.present).toBe(true);
    expect(new Date(night.startedAt).getHours()).toBeGreaterThanOrEqual(20);
    expect(night.slots.at(-1).startsAt).toBeGreaterThan(atHour(NOW + DAY, 0)); // past midnight
    setLiveStore(emptyStore());
  });
  it('tailor slots run across midnight; overtime stops 2 h before the next start', async () => {
    const { firstSlotWindow, nextStandardWindow } = await import('../tailor/rules.js');
    const { reducer, initialState } = await import('../tailor/state.js');
    const night = { startHour: 21, endHour: 6 };
    const at = (d, h, m = 0) => atHour(NOW + d * DAY, h) + m * 60000;
    expect(firstSlotWindow(at(0, 20, 30), night)).toEqual({ startsAt: at(0, 20, 30), endsAt: at(0, 22) }); // early start joins 9–10 pm
    expect(nextStandardWindow(at(1, 0), night)).toEqual({ startsAt: at(1, 0), endsAt: at(1, 1) }); // 12–1 am
    expect(nextStandardWindow(at(1, 6), night)).toBeNull(); // shift over at 6 am
    expect(firstSlotWindow(at(1, 7), night)).toBeNull(); // after the shift: overtime only
    let st = reducer({ ...initialState, tailorId: 'T03' }, { type: 'START_SHIFT', now: at(0, 21, 5), schedule: night, shiftId: 'N' });
    expect(st.shift.date).toBe(new Date(at(0, 12)).toLocaleDateString('en-CA'));
    st = reducer(st, { type: 'TICK', now: at(1, 6, 30) });
    expect(st.shift.slots).toHaveLength(9); // 9:05–10 pm … 5–6 am
    expect(st.shift.afterHours).toBe(true);
    st = reducer(st, { type: 'ADD_OVERTIME', now: at(1, 18, 30) });
    expect(st.shift.slots.at(-1)).toMatchObject({ overtime: true, endsAt: at(1, 19) }); // capped at 7 pm
    const late = reducer({ ...st, shift: { ...st.shift, slots: st.shift.slots.map((x) => ({ ...x, status: 'submitted' })), afterHours: true } }, { type: 'ADD_OVERTIME', now: at(1, 19, 10) });
    expect(late.shift.slots).toHaveLength(st.shift.slots.length); // no overtime within 2 h of tonight's start
  });
});

describe('attendance', () => {
  const floor = buildFloor(NOW, emptyOverlay(), null);
  it('tailors are present from their sign-in; helpers are not marked today', () => {
    const rows = attendanceDay(NOW, { now: NOW, floor });
    const t = rows.find((r) => r.id === 'T04');
    expect(t.present).toBe(true);
    expect(t.out).toBeNull(); // still working at 3:30 PM
    expect(t.workingMs).toBeLessThan(t.totalMs); // lunch and the 10:20 repair are not working time
    expect(t.machines).toEqual(['M04']);
    expect(rows.find((r) => r.id === 'H01')).toMatchObject({ present: false, unmarked: true });
  });
  it('earlier days: helpers were marked, and one tailor forgot to sign out (out = end of shift)', () => {
    const y = atHour(NOW, 0) - DAY;
    const yFloor = buildFloor(y + 21 * 3600000, emptyOverlay(), null);
    const rows = attendanceDay(y, { now: NOW, floor: yFloor });
    expect(rows.filter((r) => r.role === 'tailor' && r.present)).toHaveLength(20);
    expect(rows.filter((r) => r.outAuto)).toHaveLength(1);
    expect(rows.filter((r) => r.role !== 'tailor' && r.source === 'marked').length).toBeGreaterThan(0);
  });
  it('a correction is checked, replaces the record and keeps the earlier version', () => {
    expect(validateCorrection({ present: true, in: '9:00', out: '' })).toEqual({ in: 'timeFormat' });
    expect(validateCorrection({ present: true, in: '10:00', out: '09:00' })).toEqual({ out: 'outBeforeIn' });
    const key = '2026-12-18';
    const row = attendanceDay(NOW, { now: NOW, floor }).find((r) => r.id === 'H01');
    let att = setAttendance({}, key, 'H01', { present: true, in: '09:05', out: '' }, row, NOW, 'S01');
    att = setAttendance(att, key, 'H01', { present: true, in: '09:00', out: '' }, row, NOW + 1, 'A01');
    const h = attendanceDay(NOW, { now: NOW, floor, corrections: att }).find((r) => r.id === 'H01');
    expect(h).toMatchObject({ present: true, corrected: { by: 'A01', in: '09:00' } });
    expect(h.totalMs).toBe(6.5 * 3600000);
    expect(att[key].H01.history).toEqual([{ present: false, in: null, out: null, auto: false }, { present: true, in: '09:05', out: null, by: 'S01', at: NOW }]);
  });
});

describe('attendance working hours', () => {
  it('a lunch break during a repair is not counted twice', () => {
    const floor = buildFloor(NOW, emptyOverlay(), null);
    const t = attendanceDay(NOW, { now: NOW, floor }).find((r) => r.id === 'T04');
    // In about 9:00, repair from 10:20 still open at 3:30 PM: about 1h20m of work.
    expect(t.workingMs).toBeGreaterThan(60 * 60000);
    expect(t.workingMs).toBeLessThan(100 * 60000);
  });
});

describe('overtime', () => {
  it('counts time after the end of the shift, not an automatic out time', () => {
    const floor = buildFloor(NOW, emptyOverlay(), null);
    const key = '2026-12-18';
    const row = attendanceDay(NOW, { now: NOW, floor }).find((r) => r.id === 'H02');
    const att = setAttendance({}, key, 'H02', { present: true, in: '09:00', out: '19:30' }, row, NOW, 'A01');
    const late = new Date('2026-12-18T20:00:00').getTime();
    const h = attendanceDay(NOW, { now: late, floor, corrections: att }).find((r) => r.id === 'H02');
    expect(h.overtimeMs).toBe(90 * 60000);
    const y = atHour(NOW, 0) - DAY;
    const yRows = attendanceDay(y, { now: NOW, floor: buildFloor(y + 21 * 3600000, emptyOverlay(), null) });
    expect(yRows.find((r) => r.outAuto).overtimeMs).toBe(0);
  });
});
