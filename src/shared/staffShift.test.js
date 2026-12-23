import { describe, it, expect, afterEach } from 'vitest';
import { staffShiftKey, staffShiftOf, startStaffShift, endStaffShift } from './staffShift.js';
import { attendanceDay, setAttendance, dateKey } from './attendance.js';
import { setLiveStore, people } from './settings.js';
import { buildFloor, emptyOverlay } from '../supervisor/floor.js';
import { emptyStore, validateEmployee, addEmployee, payOf, employeeCard, staffList } from '../admin/rules.js';
import { updateUser, validateUserEdit } from '../admin/settingsRules.js';

const NOW = new Date('2026-12-21T09:05:00').getTime();
const H = 3600000;
afterEach(() => setLiveStore({}));

describe("supervisors start and end their own shift (21 Dec 2026)", () => {
  it('Start records the in time once; End records the out time; Start again keeps the first in time', () => {
    const key = staffShiftKey(NOW);
    expect(key).toBe('2026-12-21');
    let rec = startStaffShift({}, key, 'S01', NOW);
    expect(staffShiftOf(rec, key, 'S01')).toEqual({ in: NOW, out: null });
    expect(startStaffShift(rec, key, 'S01', NOW + H)).toBe(rec); // pressing Start twice changes nothing
    rec = endStaffShift(rec, key, 'S01', NOW + 9 * H);
    expect(staffShiftOf(rec, key, 'S01').out).toBe(NOW + 9 * H);
    expect(() => endStaffShift(rec, key, 'S01', NOW + 9 * H)).toThrow();
    rec = startStaffShift(rec, key, 'S01', NOW + 10 * H);
    expect(staffShiftOf(rec, key, 'S01')).toMatchObject({ in: NOW, out: null, restarts: [NOW + 10 * H] });
  });

  it('counts as attendance: in at Start, still working, then out at End with overtime after 6 pm', () => {
    const key = staffShiftKey(NOW);
    const floor = buildFloor(NOW + 3 * H, emptyOverlay(), null);
    let rec = startStaffShift({}, key, 'S01', NOW);
    let s = attendanceDay(NOW, { now: NOW + 3 * H, floor, staffShifts: rec }).find((r) => r.id === 'S01');
    expect(s).toMatchObject({ present: true, in: NOW, out: null, source: 'app' });
    expect(attendanceDay(NOW, { now: NOW + 3 * H, floor, staffShifts: rec }).find((r) => r.id === 'S02')).toMatchObject({ present: false, unmarked: true });
    rec = endStaffShift(rec, key, 'S01', NOW + 10 * H); // 7:05 pm
    s = attendanceDay(NOW, { now: NOW + 11 * H, floor, staffShifts: rec }).find((r) => r.id === 'S01');
    expect(s).toMatchObject({ present: true, out: NOW + 10 * H, outAuto: false });
    expect(s.overtimeMs).toBe(65 * 60000);
  });

  it('never pressed End: out time becomes the end of the shift once overtime can no longer run', () => {
    const key = staffShiftKey(NOW);
    const rec = startStaffShift({}, key, 'S01', NOW);
    const nextMorning = new Date('2026-12-22T08:00:00').getTime();
    const s = attendanceDay(NOW, { now: nextMorning, floor: [], staffShifts: rec }).find((r) => r.id === 'S01');
    expect(s).toMatchObject({ present: true, outAuto: true, out: new Date('2026-12-21T18:00:00').getTime(), overtimeMs: 0 });
  });

  it('nobody corrects their own attendance; the owner can correct a supervisor', () => {
    const row = attendanceDay(NOW, { now: NOW, floor: [] }).find((r) => r.id === 'S01');
    const key = dateKey(NOW);
    expect(() => setAttendance({}, key, 'S01', { present: true, in: '08:00', out: '' }, row, NOW, 'S01')).toThrow('Own attendance');
    const att = setAttendance({}, key, 'S01', { present: true, in: '08:55', out: '' }, row, NOW, 'A01');
    expect(attendanceDay(NOW, { now: NOW, floor: [], corrections: att }).find((r) => r.id === 'S01')).toMatchObject({ present: true, corrected: { by: 'A01' } });
    // A supervisor can still mark helpers and the other supervisor.
    expect(() => setAttendance({}, key, 'H01', { present: true, in: '09:00', out: '' }, row, NOW, 'S01')).not.toThrow();
  });
});

describe('helpers are paid a daily wage, attendance only (21 Dec 2026)', () => {
  const good = { name: 'Priya', role: 'helper', id: 'H05', pin: '246813', phone: '9876543210', salary: '520', joinedOn: '2026-12-01', designation: 'Helper' };
  it('a helper has a daily wage, a supervisor a monthly salary, a tailor neither', () => {
    expect(payOf(people().find((p) => p.id === 'H01'))).toEqual({ per: 'day', paise: 50000 });
    expect(payOf(people().find((p) => p.id === 'S01'))).toEqual({ per: 'month', paise: 2200000 });
    expect(payOf(people().find((p) => p.id === 'T01'))).toBeNull();
  });
  it('the daily wage is checked as a day amount and saved as one', () => {
    const staff = staffList(emptyStore());
    expect(validateEmployee(good, staff)).toEqual({});
    expect(validateEmployee({ ...good, salary: '12000' }, staff).salary).toBe('tooHigh'); // a month's pay typed as a day's
    const s = addEmployee(emptyStore(), good, staff, NOW, 'A01');
    expect(s.employees[0]).toMatchObject({ dailyWagePaise: 52000 });
    expect(s.employees[0].salaryPaise).toBeUndefined();
    const h = people(s).find((p) => p.id === 'H01');
    expect(validateUserEdit(h, { name: 'Pavithra', phone: '', salary: '540', joinedOn: h.joinedOn, today: '2026-12-21' })).toEqual({});
    expect(people(updateUser(s, 'H01', { name: 'Pavithra', phone: '', salary: '540' }, NOW, 'A01')).find((p) => p.id === 'H01').dailyWagePaise).toBe(54000);
  });
  it("the card's earnings are present days × the daily wage", () => {
    const att = setAttendance({}, dateKey(NOW), 'H01', { present: true, in: '09:00', out: '' }, null, NOW, 'S01');
    const card = employeeCard(people().find((p) => p.id === 'H01'), [], NOW, 'd7', { ...emptyOverlay(), attendance: att });
    expect(card.pay).toEqual({ per: 'day', paise: 50000 });
    expect(card.wageEarnedPaise).toBe(card.presentDays * 50000);
    expect(card.presentDays).toBeGreaterThan(0);
  });
});
