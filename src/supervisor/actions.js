// The floor actions shared by supervisor and admin (the owner can do everything the supervisor can).
// Each change is recorded with who made it: the supervisor's ID (S01) or the admin's (A01).
import { approveBatch, fixAlert, changeMachine, emptyOverlay } from './floor.js';
import { addConsumable, editConsumable, recordReady, recordDispatch, recordCount, recordDamage, emptyHandover } from './stage2.js';
import { addPartChanges } from '../shared/parts.js';
import { addStockIn, stockItems } from '../shared/stock.js';
import { assignOrder } from '../shared/orders.js';
import { liveStore } from '../shared/settings.js';
import { play } from '../shared/sounds.js';
import { setAttendance } from '../shared/attendance.js';

// The parts of the supervisor record that are shared floor data (not one person's settings).
export const OVERLAY_KEYS = ['approvals', 'fixedAlerts', 'moves', 'consumableAdds', 'consumableEdits', 'handover', 'attendance', 'partChanges', 'stockIns', 'assignments', 'staffShifts'];
export const pickOverlay = (s) => Object.fromEntries(OVERLAY_KEYS.filter((k) => s?.[k] !== undefined).map((k) => [k, s[k]]));

// update(fn): fn gets the current floor record and returns the parts that change.
export function floorActions({ floor, now, by, update, tr, toast, ui }) {
  return {
    open: (id, approve = false) => ui.open(id, approve),
    pickMachine: (tailorId) => ui.pick(tailorId),
    askFix: (alert) => ui.askFix(alert),
    changeMachine: (tailorId, to) => {
      const a = floor.find((x) => x.id === tailorId); const b = floor.find((x) => x.machine === to);
      update((s) => changeMachine(s, floor, tailorId, to, now, by));
      play('machineChanged');
      toast(tr('swappedToast', { a: a.name, to, b: b.name, from: a.machine }));
      ui.pick(null);
    },
    // Needle changes are marked done at once; a repair asks for the service cost first (S-08).
    // Parts fitted while fixing are recorded against the machine and the alert; their total is part of the repair cost.
    fix: (alertId, extra = {}) => update((s) => ({
      ...fixAlert(s, alertId, now, by, extra),
      ...(extra.parts?.length ? { partChanges: addPartChanges(s.partChanges, extra.machine, extra.parts, 'repair', now, by, { alertId, note: extra.note ?? '' }) } : {}),
    })),
    // Routine maintenance: parts changed without a breakdown.
    recordParts: (machine, lines, note) => {
      update((s) => ({ partChanges: addPartChanges(s.partChanges, machine, lines, 'maintenance', now, by, { note }) }));
      play('saved');
      toast(tr('partsSaved', { m: machine }));
    },
    // "Received now": a part bought on the spot, recorded into stock before fitting it (client's decision 19 Dec).
    // Parallel orders (20 Dec 2026): put a tailor on an active job order, from now.
    assignOrder: (tailor, billNo) => {
      update((s) => ({ assignments: assignOrder(s, tailor.id, billNo, now, by).assignments }));
      play('saved');
      toast(tr('assignedToast', { name: tailor.name, b: billNo }));
    },
    receiveStock: (form, machine = null) => {
      update((s) => ({ stockIns: addStockIn(s, form, stockItems(liveStore()), now, by, machine).stockIns }));
      play('saved');
      toast(tr('receivedToast', { n: form.qty, p: form.name }));
    },
    recordCount: (flow, entries, checkedBy) => {
      update((s) => ({ handover: recordCount(s.handover ?? emptyHandover(), flow, entries, checkedBy, now, by) }));
      play('saved');
      toast(tr('countSaved', { b: flow.job.billNo }));
    },
    recordDamage: (flow, form) => {
      update((s) => ({ handover: recordDamage(s.handover ?? emptyHandover(), flow, form, now, by) }));
      play('saved');
      toast(tr('damageSaved', { n: form.pieces }));
    },
    addConsumable: (machine, kind, amount) => update((s) => addConsumable(s, machine, kind, amount, now, by)),
    editConsumable: (log, amount) => update((s) => editConsumable(s, log, amount, now, by)),
    markReady: (flow, entries) => {
      update((s) => ({ handover: recordReady(s.handover ?? emptyHandover(), flow, entries, now, by) }));
      play('saved');
      toast(tr('readyToast', { n: Object.values(entries).reduce((a, v) => a + (Number(v) || 0), 0) }));
    },
    dispatch: (flow, form) => {
      update((s) => ({ handover: recordDispatch(s.handover ?? emptyHandover(), flow, form, now, by) }));
      play('approved');
      toast(tr('dispatchToast', { n: Object.values(form.items).reduce((a, v) => a + (Number(v) || 0), 0) }));
    },
    // S-16 / S-17: mark a helper present, fix a forgotten sign-out. Kept with who and when (BR-13).
    markAttendance: (key, row, form) => {
      update((s) => ({ attendance: setAttendance(s.attendance ?? {}, key, row.id, form, row, now, by) }));
      play('saved');
      toast(tr('attendanceSaved', { name: row.name }));
    },
    approve: (tailor, entries) => {
      update((s) => approveBatch(s, entries, now, by));
      play('saved');
      const n = entries.reduce((a, e) => a + e.qty - Number(e.returned), 0);
      toast(tr('approvedToast', { n, name: tailor.name }));
      ui.open(null);
    },
  };
}

export const withOverlayDefaults = (s) => ({ ...emptyOverlay(), ...s });
