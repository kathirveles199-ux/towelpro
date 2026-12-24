// The floor actions shared by supervisor and admin (the owner can do everything the supervisor can).
// Each change is recorded with who made it: the supervisor's ID (S01) or the admin's (A01).
import { approveBatch, fixAlert, changeMachine, emptyOverlay } from './floor.js';
import { addConsumable, editConsumable, recordDispatch, recordCounting, recordDamage, emptyHandover } from './stage2.js';
import { addPartChanges } from '../shared/parts.js';
import { addStockIn, addIssue, stockItems, threadUnit } from '../shared/stock.js';
import { assignOrder } from '../shared/orders.js';
import { USES_SERVER } from '../shared/api.js';
import { send } from '../shared/serverData.js';
import { sendFloor, refreshFloor } from '../shared/serverFloor.js';
import { liveStore } from '../shared/settings.js';
import { play } from '../shared/sounds.js';
import { setAttendance } from '../shared/attendance.js';
import { markRegister } from '../shared/register.js';

// The parts of the supervisor record that are shared floor data (not one person's settings).
export const OVERLAY_KEYS = ['approvals', 'fixedAlerts', 'moves', 'consumableAdds', 'consumableEdits', 'handover', 'attendance', 'partChanges', 'stockIns', 'assignments', 'staffShifts', 'register', 'stockOuts'];
export const pickOverlay = (s) => Object.fromEntries(OVERLAY_KEYS.filter((k) => s?.[k] !== undefined).map((k) => [k, s[k]]));

// update(fn): fn gets the current floor record and returns the parts that change.
export function floorActions({ floor, now, by, update, tr, toast, ui }) {
  // Factory build: the server records it; answers true when saved.
  const tell = async (url, body) => {
    const r = await sendFloor(url, body);
    if (!r.ok && r.code !== 'busy') toast(tr(r.code === 'offline' ? 'offlineNotSaved' : 'notSaved'));
    return r.ok;
  };
  const approved = (name, entries) => toast(tr('approvedToast', { n: entries.reduce((a, e) => a + e.qty - Number(e.returned), 0), name }));
  const toSend = (entries) => ({ entries: entries.map((e) => ({ lineId: e.lineId, returned: Number(e.returned) })) });
  const work = (action, args) => tell('/api/work', { action, args });
  const partLines = (lines) => lines.map((l) => ({ part: l.part, qty: String(l.qty), cost: String(l.cost) }));
  return {
    approveEarlier: async (entries, name) => {
      if (!await tell('/api/floor/approvals', toSend(entries))) return;
      play('saved'); approved(name, entries);
    },
    open: (id, approve = false) => ui.open(id, approve),
    pickMachine: (tailorId) => ui.pick(tailorId),
    askFix: (alert) => ui.askFix(alert),
    changeMachine: async (tailorId, to) => {
      const a = floor.find((x) => x.id === tailorId); const b = floor.find((x) => x.machine === to);
      if (USES_SERVER) { if (!await tell('/api/floor/moves', { tailorId, toMachine: to })) return; }
      else update((s) => changeMachine(s, floor, tailorId, to, now, by));
      play('machineChanged');
      toast(tr('swappedToast', { a: a.name, to, b: b.name, from: a.machine }));
      ui.pick(null);
    },
    // Needle changes are marked done at once; a repair asks for the service cost first (S-08).
    // Parts fitted while fixing are recorded against the machine and the alert; their total is part of the repair cost.
    fix: async (alertId, extra = {}) => {
      if (USES_SERVER) {
        return tell(`/api/floor/alerts/${encodeURIComponent(alertId)}/fix`, { ...(extra.costPaise ? { servicePaise: extra.costPaise } : {}), ...(extra.note ? { note: extra.note } : {}), ...(extra.parts?.length ? { parts: partLines(extra.parts) } : {}) });
      }
      update((s) => ({
        ...fixAlert(s, alertId, now, by, extra),
        ...(extra.parts?.length ? { partChanges: addPartChanges(s.partChanges, extra.machine, extra.parts, 'repair', now, by, { alertId, note: extra.note ?? '' }) } : {}),
      }));
      return true;
    },
    // Routine maintenance: parts changed without a breakdown.
    recordParts: async (machine, lines, note) => {
      if (USES_SERVER) { if (!await work('recordParts', { machine, lines: partLines(lines), note: note ?? '' })) return; }
      else update((s) => ({ partChanges: addPartChanges(s.partChanges, machine, lines, 'maintenance', now, by, { note }) }));
      play('saved');
      toast(tr('partsSaved', { m: machine }));
    },
    // "Received now": a part bought on the spot, recorded into stock before fitting it (client's decision 19 Dec).
    // Parallel orders (20 Dec 2026): put a tailor on an active job order, from now.
    assignOrder: async (tailor, billNo) => {
      // Factory build: the server keeps assignments, so the tailor's phone sees it.
      if (USES_SERVER) {
        const r = await send('POST', '/api/assignments', { tailorId: tailor.id, billNo });
        if (!r.ok) { toast(tr(r.data.code === 'offline' ? 'offlineNotSaved' : 'notSaved')); return; }
      } else update((s) => ({ assignments: assignOrder(s, tailor.id, billNo, now, by).assignments }));
      if (USES_SERVER) refreshFloor();
      play('saved');
      toast(tr('assignedToast', { name: tailor.name, b: billNo }));
    },
    receiveStock: async (form, machine = null) => {
      if (USES_SERVER) { if (!await work('receiveStock', { form, machine })) return; }
      else update((s) => ({ stockIns: addStockIn(s, form, stockItems(liveStore()).map((i) => ({ ...i, priceBy: 1 })), now, by, machine).stockIns }));
      play('saved');
      toast(tr('receivedToast', { n: form.qty, p: form.name }));
    },
    // An oil bottle is finished: it leaves the stock now (owner, 23 Dec 2026).
    finishBottle: async (form) => {
      if (USES_SERVER) { if (!await work('issueStock', { form })) return; }
      else update((s) => ({ stockOuts: addIssue(s, form, liveStore(), floor, now, by).stockOuts }));
      play('saved');
      toast(tr('bottleToast', { n: form.qty, p: form.name }));
    },
    // The admin's own store items: issued to a machine, or for the floor in general.
    issueStock: async (form) => {
      if (USES_SERVER) { if (!await work('issueStock', { form })) return; }
      else update((s) => ({ stockOuts: addIssue(s, form, liveStore(), floor, now, by).stockOuts }));
      play('saved');
      toast(tr('issuedToast', { n: form.qty, p: form.name }));
    },
    // The supervisor's manual attendance: present or absent, seen on the floor.
    markRegister: (key, row, present) => {
      if (USES_SERVER) { tell('/api/records', { action: 'markRegister', args: { date: key, id: row.id, present } }); return; }
      update((s) => ({ register: markRegister(s.register ?? {}, key, row.id, present, now, by) }));
    },
    // Arrival count and ready to dispatch in one step (22 Dec 2026).
    recordCounting: async (flow, form) => {
      if (USES_SERVER) { if (!await work('recordCounting', { billNo: flow.job.billNo, form })) return; }
      else update((s) => ({ handover: recordCounting(s.handover ?? emptyHandover(), flow, form, now, by) }));
      play('saved');
      toast(tr('countSaved', { b: flow.job.billNo }));
    },
    recordDamage: async (flow, form) => {
      if (USES_SERVER) { if (!await work('recordDamage', { billNo: flow.job.billNo, form })) return; }
      else update((s) => ({ handover: recordDamage(s.handover ?? emptyHandover(), flow, form, now, by) }));
      play('saved');
      toast(tr('damageSaved', { n: form.pieces }));
    },
    addConsumable: (machine, kind, amount, unit) => (USES_SERVER ? work('addConsumable', { machine, kind, amount, unit })
      : update((s) => addConsumable(s, machine, kind, amount, now, by, unit ?? threadUnit(liveStore())))),
    editConsumable: (log, amount) => (USES_SERVER ? work('editConsumable', { id: log.id, amount }) : update((s) => editConsumable(s, log, amount, now, by))),
    dispatch: async (flow, form) => {
      if (USES_SERVER) { if (!await work('dispatch', { billNo: flow.job.billNo, form })) return; }
      else update((s) => ({ handover: recordDispatch(s.handover ?? emptyHandover(), flow, form, now, by) }));
      play('approved');
      toast(tr('dispatchToast', { n: Object.values(form.items).reduce((a, v) => a + (Number(v) || 0), 0) }));
    },
    // S-16 / S-17: mark a helper present, fix a forgotten sign-out. Kept with who and when (BR-13).
    markAttendance: async (key, row, form) => {
      if (USES_SERVER) {
        const { present, in: inTime, out, note } = form;
        if (!await tell('/api/records', { action: 'setAttendance', args: { date: key, id: row.id, form: { present, in: inTime, out, note } } })) return;
      } else update((s) => ({ attendance: setAttendance(s.attendance ?? {}, key, row.id, form, row, now, by) }));
      play('saved');
      toast(tr('attendanceSaved', { name: row.name }));
    },
    approve: async (tailor, entries) => {
      if (USES_SERVER) { if (!await tell('/api/floor/approvals', toSend(entries))) return; }
      else update((s) => approveBatch(s, entries, now, by));
      play('saved');
      approved(tailor.name, entries);
      ui.open(null);
    },
  };
}

export const withOverlayDefaults = (s) => ({ ...emptyOverlay(), ...s });

// Factory build: machine entries, parts and stock movements as the server recorded them.
export const machineRecords = (w) => ({
  consumableAdds: w?.consumableAdds ?? [], consumableEdits: w?.consumableEdits ?? {}, partChanges: w?.partChanges ?? [], stockIns: w?.stockIns ?? [], stockOuts: w?.stockOuts ?? [],
});
