// The supervisor's floor on the server: what every tailor is doing, approving pieces, closing repair and
// needle alerts, and changing machines. It uses the supervisor screen's own rules (src/supervisor/floor.js).
import { reducer, advance } from '../src/tailor/state.js';
import { liveTailor, emptyOverlay, validateReturn, changeMachine } from '../src/supervisor/floor.js';
import { machineAt } from '../src/shared/machines.js';
import { activeJobs, billAt } from '../src/shared/orders.js';
import { loadDay, saveDay, loadMoves, machineNow } from './tailorDay.js';
import { loadStore } from './orders.js';
import { audit } from './db.js';
import { fitParts } from './work.js';

const who = (s) => ({ personId: s.person.id, sessionId: s.sessionId });
const dateOf = (t) => new Date(t).toLocaleDateString('en-CA'); // yyyy-mm-dd on the factory's clock

const tailors = async (db) => (await db.query("select id, name, home_machine from people where role = 'tailor' and active order by id")).rows
  .map((p) => ({ id: p.id, name: p.name, machine: p.home_machine }));

// Every open alert, by the machine it belongs to: it stays there when its tailor moves.
const openAlerts = async (db) => (await db.query("select id, kind, machine_id, tailor_id, at from machine_alerts where status = 'open' order by at")).rows
  .map((a) => ({ id: a.id, kind: a.kind, machine: a.machine_id, tailorId: a.tailor_id, at: a.at.getTime(), status: 'open' }));

export async function floorFor(db, now) {
  const store = await loadStore(db);
  const active = activeJobs(store.jobOrders, store.activeBills);
  const moves = await loadMoves(db, now);
  const assignments = (await db.query('select tailor_id, bill_no, at from assignments order by id')).rows.map((a) => ({ tailorId: a.tailor_id, billNo: a.bill_no, at: a.at.getTime() }));
  const alerts = await openAlerts(db);
  const broken = new Set(alerts.filter((a) => a.kind === 'repair').map((a) => a.machine));
  const closedToday = (await db.query("select id, closed_at, fixed_by, service_paise, note from machine_alerts where status = 'closed' and closed_at >= $1", [new Date(new Date(now).setHours(0, 0, 0, 0))])).rows;
  const fixedAlerts = Object.fromEntries(closedToday.map((a) => [a.id, { at: a.closed_at.getTime(), by: a.fixed_by, costPaise: a.service_paise ?? 0, note: a.note ?? '' }]));
  const out = [];
  for (const t of await tailors(db)) {
    const { state } = await loadDay(db, t.id, dateOf(now));
    const live = liveTailor(t, advance(state, now), emptyOverlay()); // shows where the clock has got to; saves nothing
    const machine = machineAt(t.id, t.machine, moves);
    let { status } = live;
    if (live.present && !['ended', 'notStarted'].includes(status)) {
      if (broken.has(machine)) status = 'repair';
      else if (status === 'repair') status = 'working';
    }
    // Open alerts come from the table (with their machine, and also from a day already closed).
    const mine = [...alerts.filter((a) => a.tailorId === t.id), ...live.alerts.filter((a) => a.status !== 'open')];
    out.push({ ...live, alerts: mine, status, homeMachine: t.machine, machine, billNo: billAt({ ...t, homeMachine: t.machine, sample: false }, now, assignments, active) });
  }
  // Pieces waiting for a count, whatever day they were entered: a closed day must not hide them.
  const pending = (await db.query(
    `select l.id, l.bill_no, l.item_id, l.stitch, l.colour, l.qty, s.starts_at, s.ends_at, d.tailor_id, d.work_date
       from piece_lines l join hour_slots s on s.id = l.slot_id join tailor_shifts d on d.id = s.tailor_shift_id
      where l.approved is null and l.qty > 0 order by s.starts_at, l.line_no`)).rows.map((r) => ({
    lineId: r.id, tailorId: r.tailor_id, date: r.work_date, billNo: r.bill_no, itemId: r.item_id, stitch: r.stitch, colour: r.colour, qty: r.qty,
    startsAt: r.starts_at.getTime(), endsAt: r.ends_at.getTime(),
  }));
  return { tailors: out, alerts, pending, moves, fixedAlerts };
}

// entries: [{ lineId, returned }]. The whole batch is saved, or none of it.
// A tailor on a machine under repair is waiting, not working; off it (or once it is fixed) they work again.
// Used after anything that can change that: a repair closed, a machine change, starting or resuming work.
export async function settle(db, tailorId, now) {
  const machine = await machineNow(db, tailorId, now);
  const broken = (await openAlerts(db)).some((a) => a.kind === 'repair' && a.machine === machine);
  await updateDay(db, tailorId, now, (s) => {
    if (!s.shift || s.shift.endedAt || s.shift.ending) return s;
    if (broken && !s.shift.pause) return reducer(s, { type: 'PAUSE', reason: 'repair', now });
    if (!broken && s.shift.pause?.reason === 'repair') return reducer(s, { type: 'RESUME', now });
    return s;
  });
}

export async function approveLines(db, session, entries, now) {
  const ids = entries.map((e) => e.lineId);
  if (new Set(ids).size !== ids.length) return { status: 400, body: { code: 'invalid' } };
  const { rows } = await db.query('select id, qty, approved from piece_lines where id = any($1)', [ids]);
  const byId = new Map(rows.map((r) => [r.id, r]));
  if (byId.size !== ids.length) return { status: 404, body: { code: 'notFound' } };
  if (rows.some((r) => r.approved != null)) return { status: 409, body: { code: 'alreadyApproved' } };
  const errors = Object.fromEntries(entries.map((e) => [e.lineId, validateReturn(e.returned, byId.get(e.lineId).qty)]).filter(([, bad]) => bad));
  if (Object.keys(errors).length) return { status: 400, body: { code: 'invalid', errors } };
  for (const e of entries) {
    await db.query('update piece_lines set approved = qty - $2, returned = $2, approved_at = $3, approved_by = $4 where id = $1',
      [e.lineId, e.returned, new Date(now), session.person.id]);
  }
  await audit(db, { ...who(session), action: 'approve', entity: 'pieceLines', after: { entries } });
  return { status: 200, body: { approved: entries.length } };
}

// Apply a change to one tailor's open day, with the tailor screen's own rule (a repair pause ends, and so on).
async function updateDay(db, tailorId, now, change) {
  const { rowId, state } = await loadDay(db, tailorId);
  if (!rowId) return;
  const machine = await machineNow(db, tailorId, now);
  await saveDay(db, tailorId, rowId, change(advance(state, now)), machine);
}

export async function fixAlert(db, session, alertId, { servicePaise = 0, note = '', parts = [] }, now) {
  const { rows: [a] } = await db.query('select tailor_id, kind, status, machine_id from machine_alerts where id = $1', [alertId]);
  if (!a) return { status: 404, body: { code: 'notFound' } };
  if (a.status !== 'open') return { status: 409, body: { code: 'alreadyFixed' } };
  if (a.kind !== 'repair' && servicePaise) return { status: 400, body: { code: 'invalid' } };
  // Parts fitted during the repair come out of stock; a shortage refuses the whole fix.
  if (parts.length) {
    if (a.kind !== 'repair') return { status: 400, body: { code: 'invalid' } };
    const r = await fitParts(db, { machine: a.machine_id, lines: parts, kind: 'repair', alertId, note }, session.person.id, now);
    if (r.status !== 200) return r;
  }
  await updateDay(db, a.tailor_id, now, (s) => reducer(s, { type: 'APPLY_SUPERVISOR', now, overlay: { fixedAlerts: { [alertId]: { at: now } } } }));
  // Also covers an alert from a day already closed.
  await db.query("update machine_alerts set status = 'closed', closed_at = $2, fixed_by = $3, service_paise = $4, note = $5 where id = $1",
    [alertId, new Date(now), session.person.id, servicePaise, note.trim() || null]);
  // Whoever is on that machine now (and whoever raised it) may start working again.
  const moves = await loadMoves(db, now);
  for (const t of await tailors(db)) {
    if (t.id === a.tailor_id || machineAt(t.id, t.machine, moves) === a.machine_id) await settle(db, t.id, now);
  }
  await audit(db, { ...who(session), action: 'fixAlert', entity: 'alert', entityId: alertId, after: { servicePaise, note } });
  return { status: 200, body: { fixed: alertId } };
}

export async function swapMachines(db, session, { tailorId, toMachine }, now) {
  const moves = await loadMoves(db, now);
  const alerts = await openAlerts(db);
  const floor = (await tailors(db)).map((t) => {
    const machine = machineAt(t.id, t.machine, moves);
    return { id: t.id, machine, homeMachine: t.machine, slots: [], alerts: alerts.filter((x) => x.machine === machine) };
  });
  let move;
  try {
    move = changeMachine({ moves: [] }, floor, tailorId, toMachine, now, session.person.id).moves[0];
  } catch {
    return { status: 409, body: { code: 'notAllowed' } };
  }
  // Move the two tailors' own days first: leaving a broken machine ends the repair wait.
  for (const m of [move.a, move.b]) {
    const home = floor.find((t) => t.id === m.tailorId).homeMachine;
    await updateDay(db, m.tailorId, now, (s) => reducer({ ...s, machine: m.from }, { type: 'APPLY_SUPERVISOR', now, machine: m.to, homeMachine: home }));
  }
  await db.query('insert into machine_moves (at, by, tailor_a, from_a, to_a, tailor_b, from_b, to_b) values ($1,$2,$3,$4,$5,$6,$7,$8)',
    [new Date(now), session.person.id, move.a.tailorId, move.a.from, move.a.to, move.b.tailorId, move.b.from, move.b.to]);
  for (const m of [move.a, move.b]) await settle(db, m.tailorId, now);
  await audit(db, { ...who(session), action: 'changeMachine', entity: 'person', entityId: tailorId, after: move });
  return { status: 201, body: { a: move.a, b: move.b } };
}
