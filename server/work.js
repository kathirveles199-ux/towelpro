// Stock and materials, parts, the supervisor's machine entries, delivery, and earlier days on the floor.
// The database is read into the shape the screens use; a change goes through the app's own rule and only
// what is new is written.
import { emptyOverlay } from '../src/supervisor/floor.js';
import { addConsumable, editConsumable, consumableLogs, handoverFlow, withStatus, emptyHandover, recordCounting, recordDamage, recordDispatch } from '../src/supervisor/stage2.js';
import { addStockIn, addIssue, stockItems, partStock, stockShortfall, partKey } from '../src/shared/stock.js';
import { addPartChanges, validatePartLine, partsList } from '../src/shared/parts.js';
import { setServerWork } from '../src/shared/serverDays.js';
import { allMachines } from '../src/shared/settings.js';
import { machineAt } from '../src/shared/machines.js';
import { dateKey } from '../src/shared/attendance.js';
import { loadSetup } from './setup.js';
import { loadStore, addEarlier } from './orders.js';
import { floorFor } from './floor.js';
import { APPROVER } from './tailorDay.js';
import { audit } from './db.js';

export const HISTORY_DAYS = 92;
const ms = (d) => d?.getTime() ?? null;
const bad = (status, code) => ({ status, body: { code } });
const num = (v) => (v == null ? null : Number(v));
const opt = (key, v) => (v == null || v === '' ? {} : { [key]: v });

const allMoves = async (db) => (await db.query('select * from machine_moves order by at, id')).rows.map((m) => ({
  at: m.at.getTime(), by: m.by, a: { tailorId: m.tailor_a, from: m.from_a, to: m.to_a }, b: { tailorId: m.tailor_b, from: m.from_b, to: m.to_b },
}));

// Everything recorded on machines and for delivery. Nothing here is limited by date: stock is counted from
// the first receipt.
export async function loadWork(db) {
  const all = async (sql, args) => (await db.query(sql, args)).rows;
  const moves = await allMoves(db);
  const home = new Map((await all('select id, home_machine from people')).map((p) => [p.id, p.home_machine]));
  const byDay = Map.groupBy(moves, (m) => dateKey(m.at)); // only that day's moves matter
  const machineOf = (tailorId, at) => machineAt(tailorId, home.get(tailorId), byDay.get(dateKey(at)) ?? [], at);

  const material = (await all(`select m.*, d.tailor_id from maint_logs m join hour_slots s on s.id = m.slot_id
      join tailor_shifts d on d.id = s.tailor_shift_id order by m.at, m.id`)).map((m) => ({
    id: m.id, machine: m.machine_id ?? machineOf(m.tailor_id, m.at.getTime()) ?? null, kind: m.kind, amount: Number(m.amount), ...opt('unit', m.unit), at: m.at.getTime(), by: m.tailor_id, source: 'tailor',
  }));
  const repairs = (await all("select * from machine_alerts where kind = 'repair' order by at")).map((a) => ({
    id: a.id, machine: a.machine_id, at: a.at.getTime(), fixedAt: ms(a.closed_at), costPaise: a.service_paise ?? 0, note: a.note ?? '', status: a.status,
  }));
  const consumableAdds = (await all('select * from machine_material order by at, id')).map((m) => ({
    id: m.id, machine: m.machine_id, kind: m.kind, amount: Number(m.amount), ...opt('unit', m.unit), at: m.at.getTime(), by: m.by,
  }));
  const consumableEdits = {};
  for (const e of await all('select * from material_edits order by id')) consumableEdits[e.entry_id] = { amount: Number(e.amount), was: Number(e.was), at: e.at.getTime(), by: e.by };
  const partChanges = (await all('select * from part_changes order by at, id')).map((p) => ({
    id: p.id, machine: p.machine_id, part: p.item_key.slice(5), qty: p.qty, costPaise: Number(p.cost_paise), kind: p.kind, alertId: p.alert_id, note: p.note ?? '', at: p.at.getTime(), by: p.by,
  }));
  const receipts = (await all('select * from stock_receipts order by at, id')).map((r) => ({
    id: r.id, item: r.item_key, qty: Number(r.qty), unitPaise: Number(r.unit_paise),
    ...(r.price_paise != null ? { pricePaise: Number(r.price_paise), priceBy: 12 } : {}), ...(r.item_key === 'thread' ? { unit: r.unit } : {}),
    supplier: r.supplier ?? '', billNo: r.bill_no ?? '', at: r.at.getTime(), by: r.by, enteredAt: r.entered_at.getTime(), atMachine: r.machine_id,
  }));
  const stockOuts = (await all('select * from stock_issues order by at, id')).map((o) => ({
    id: o.id, item: o.item_key, qty: Number(o.qty), machine: o.machine_id, at: o.at.getTime(), by: o.by, costPaise: Number(o.cost_paise),
  }));
  return {
    material, repairs, consumableAdds, consumableEdits, partChanges,
    // Bought on the spot at a machine (RN-) goes in the floor record; the owner's receipts in the store.
    stockIns: receipts.filter((r) => r.id.startsWith('RN-')), receipts: receipts.filter((r) => !r.id.startsWith('RN-')),
    stockOuts, handover: await loadHandover(db),
  };
}

async function loadHandover(db) {
  const all = async (sql) => (await db.query(sql)).rows;
  const counts = {};
  for (const c of await all('select c.*, i.bill_no from arrival_counts c join job_items i on i.id = c.item_id order by c.id')) {
    const bill = (counts[c.bill_no] ??= {});
    const was = bill[c.item_id];
    bill[c.item_id] = { counted: c.counted, checkedBy: c.checked_by, at: c.at.getTime(), by: c.by, ...(was ? { was: { counted: was.counted, at: was.at, by: was.by } } : {}) };
  }
  const items = (lines, key, id) => Object.fromEntries(lines.filter((l) => l[key] === id).map((l) => [l.item_id, l.qty]));
  const readyLines = await all('select * from ready_lines');
  const sentLines = await all('select * from dispatch_lines');
  return {
    counts,
    ready: (await all('select * from ready_batches order by at, id')).map((r) => ({
      id: r.id, billNo: r.bill_no, at: r.at.getTime(), by: r.by, items: items(readyLines, 'batch_id', r.id), ...opt('checkedBy', r.checked_by),
    })),
    dispatches: (await all('select * from dispatches order by at, id')).map((d) => ({
      id: d.id, billNo: d.bill_no, at: d.at.getTime(), date: d.sent_on, by: d.by, sentBy: d.sent_by, receivedBy: d.received_by, phone: d.phone, items: items(sentLines, 'dispatch_id', d.id),
    })),
    damages: (await all('select * from damages order by at, id')).map((d) => ({
      id: d.id, billNo: d.bill_no, itemId: d.item_id, pieces: d.pieces, reason: d.reason, checkedBy: d.checked_by, tailorId: d.tailor_id, note: d.note ?? '', at: d.at.getTime(), by: d.by,
    })),
  };
}

// Earlier days as the floor screen shows them: { 'yyyy-mm-dd': [tailors] }, for the last 92 days before today.
export async function floorDays(db, now) {
  const today = dateKey(now);
  const first = new Date(now); first.setDate(first.getDate() - HISTORY_DAYS);
  const args = [dateKey(first.getTime()), today];
  const all = async (sql) => (await db.query(sql, args)).rows;
  const range = 'select id from tailor_shifts where work_date >= $1 and work_date < $2';
  const shifts = await all('select * from tailor_shifts where work_date >= $1 and work_date < $2 order by work_date, started_at');
  const slots = await all(`select * from hour_slots where tailor_shift_id in (${range}) order by starts_at, id`);
  const lines = await all(`select l.*, ${APPROVER} from piece_lines l join hour_slots s on s.id = l.slot_id left join people ap on ap.id = l.approved_by where s.tailor_shift_id in (${range}) order by l.slot_id, l.line_no`);
  const alerts = await all(`select * from machine_alerts where tailor_shift_id in (${range}) order by at`);
  const group = (rows, key) => Map.groupBy(rows, (r) => r[key]);
  const slotsOf = group(slots, 'tailor_shift_id'), linesOf = group(lines, 'slot_id'), alertsOf = group(alerts, 'tailor_shift_id');
  const tailors = (await db.query("select id, name, home_machine, active from people where role = 'tailor' order by id")).rows;
  const moves = await allMoves(db);
  const movesOf = Map.groupBy(moves, (m) => dateKey(m.at));
  const byDate = group(shifts, 'work_date');
  const out = {};
  for (const [date, list] of byDate) {
    const mineOf = group(list, 'tailor_id');
    out[date] = tailors.filter((t) => t.active || mineOf.has(t.id)).map((t) => {
      const mine = mineOf.get(t.id) ?? [];
      const at = mine.at(-1)?.shift_end.getTime() ?? new Date(`${date}T12:00`).getTime();
      const base = {
        id: t.id, name: t.name, live: true, homeMachine: t.home_machine, machine: machineAt(t.id, t.home_machine, movesOf.get(dateKey(at)) ?? [], at), pause: null,
        present: mine.length > 0, startedAt: ms(mine[0]?.started_at), status: mine.length ? 'ended' : 'notStarted',
      };
      const daySlots = mine.flatMap((d) => slotsOf.get(d.id) ?? []).map((s) => ({
        id: s.id, startsAt: ms(s.starts_at), endsAt: ms(s.ends_at), closedAt: ms(s.closed_at ?? s.ends_at), overtime: s.overtime, partial: s.partial, status: s.status,
        lines: (linesOf.get(s.id) ?? []).map((l) => ({ id: l.id, billNo: l.bill_no, itemId: l.item_id, stitch: l.stitch, colour: l.colour, qty: l.qty, ratePaise: l.rate_paise, approved: l.approved, returned: l.returned, approvedBy: l.approver })),
        maint: [],
      }));
      return {
        ...base, slots: daySlots, billNo: daySlots.flatMap((s) => s.lines).at(-1)?.billNo ?? null,
        alerts: mine.flatMap((d) => alertsOf.get(d.id) ?? []).map((a) => ({ id: a.id, kind: a.kind, machine: a.machine_id, tailorId: a.tailor_id, at: a.at.getTime(), status: a.status })),
      };
    });
  }
  return out;
}

// What the supervisor and admin screens read.
export async function workFor(db, now) {
  return { ...(await loadWork(db)), floorDays: await floorDays(db, now) };
}

// ---------- changes ----------

// The row for an item, made the first time it is used.
export async function ensureItem(db, store, key, by) {
  const it = stockItems(store).find((x) => x.key === key);
  if (!it) throw new Error('Unknown item');
  await db.query(`insert into stock_items (key, name, kind, unit, price_by, builtin, added_by) values ($1,$2,$3,$4,$5,$6,$7)
    on conflict (key) do nothing`, [key, String(it.builtin ? it.key : it.name).slice(0, 40), it.kind, it.unit, it.priceBy, !!it.builtin, by]);
  return it;
}

export async function writeReceipt(db, store, r, by) {
  const it = await ensureItem(db, store, r.item, by);
  await db.query(`insert into stock_receipts (id, item_key, qty, unit, unit_paise, price_paise, supplier, bill_no, machine_id, at, entered_at, by)
    values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
  [r.id, r.item, r.qty, r.unit ?? it.unit, r.unitPaise, r.pricePaise ?? null, r.supplier || null, r.billNo || null, r.atMachine ?? null, new Date(r.at), new Date(r.enteredAt), by]);
}

const added = (after = [], before = []) => after.filter((x) => !before.some((y) => y.id === x.id));

// Part lines fitted to a machine: checked against the list and against what the store holds.
export async function fitParts(db, { machine, lines, kind, alertId = null, note = '' }, by, now) {
  const setup = await loadSetup(db);
  const parts = partsList(setup);
  if (!allMachines(setup).includes(machine) || !Array.isArray(lines) || !lines.length || lines.length > 20
    || lines.some((l) => Object.keys(validatePartLine(l, parts)).length) || String(note).length > 200) return bad(400, 'invalid');
  const work = await loadWork(db);
  setServerWork(work);
  const stock = partStock({ ...setup, stock: { ...setup.stock, receipts: work.receipts } }, { ...emptyOverlay(), ...work }, [], now);
  if (Object.keys(stockShortfall(lines, stock)).length) return bad(409, 'notInStock');
  for (const p of addPartChanges([], machine, lines, kind, now, by, { alertId, note })) {
    await ensureItem(db, setup, partKey(p.part), by);
    await db.query('insert into part_changes (id, machine_id, item_key, qty, cost_paise, kind, alert_id, note, at, by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      [p.id, machine, partKey(p.part), p.qty, p.costPaise, kind, alertId, p.note || null, new Date(now), by]);
  }
  return { status: 200, body: { ok: true } };
}

export const WORK_ACTIONS = ['addConsumable', 'editConsumable', 'recordParts', 'receiveStock', 'issueStock', 'recordCounting', 'recordDamage', 'dispatch'];

export async function changeWork(db, session, { action, args }, now) {
  const by = session.person.id, at = new Date(now);
  const done = async (entity, entityId) => {
    await audit(db, { personId: by, sessionId: session.sessionId, action, entity, entityId: String(entityId ?? ''), after: args });
    return { status: 200, body: { ok: true } };
  };
  if (action === 'recordParts') {
    const r = await fitParts(db, { machine: args.machine, lines: args.lines, kind: 'maintenance', note: args.note ?? '' }, by, now);
    return r.status === 200 ? done('machine', args.machine) : r;
  }
  const setup = await loadSetup(db);
  const work = await loadWork(db);
  setServerWork(work);
  const store = { ...setup, stock: { ...setup.stock, receipts: work.receipts } };
  const overlay = { ...emptyOverlay(), ...work };
  const floor = (await floorFor(db, now)).tailors;
  try {
    if (action === 'addConsumable') {
      const { machine, kind, amount, unit = 'kg' } = args;
      if (!allMachines(store).includes(machine) || !['needle', 'thread', 'bobbin', 'oil'].includes(kind) || !['kg', 'm'].includes(unit)) return bad(400, 'invalid');
      const e = addConsumable(overlay, machine, kind, amount, now, by, unit).consumableAdds.at(-1);
      await db.query('insert into machine_material (id, machine_id, kind, amount, unit, at, by) values ($1,$2,$3,$4,$5,$6,$7)', [e.id, machine, kind, e.amount, e.unit ?? null, at, by]);
      return done('machine', machine);
    }
    if (action === 'editConsumable') {
      const log = allMachines(store).flatMap((m) => consumableLogs(m, now, 'all', overlay, floor)).find((l) => l.id === args.id);
      if (!log) return bad(404, 'notFound');
      const e = editConsumable(overlay, log, args.amount, now, by).consumableEdits[log.id];
      if (e && e !== overlay.consumableEdits[log.id]) await db.query('insert into material_edits (entry_id, amount, was, at, by) values ($1,$2,$3,$4,$5)', [log.id, e.amount, e.was, at, by]);
      return done('material', log.id);
    }
    if (action === 'receiveStock') {
      const machine = args.machine ?? null;
      if (machine && !allMachines(store).includes(machine)) return bad(400, 'invalid');
      const r = addStockIn(overlay, args.form ?? {}, stockItems(store).map((i) => ({ ...i, priceBy: 1 })), now, by, machine).stockIns.at(-1);
      await writeReceipt(db, store, r, by);
      return done('stock', r.item);
    }
    if (action === 'issueStock') {
      const [rec] = added(addIssue(overlay, args.form ?? {}, store, floor, now, by).stockOuts, overlay.stockOuts);
      await ensureItem(db, store, rec.item, by);
      await db.query('insert into stock_issues (id, item_key, qty, machine_id, cost_paise, at, by) values ($1,$2,$3,$4,$5,$6,$7)',
        [rec.id, rec.item, rec.qty, rec.machine, rec.costPaise, at, by]);
      return done('stock', rec.item);
    }
    // Delivery. The order as the screen sees it, with the pieces of earlier days.
    const orders = await loadStore(db);
    await addEarlier(db, orders.jobOrders, now);
    const job = withStatus(orders.jobOrders, orders.activeBills).find((j) => j.billNo === args.billNo && !j.cancelled);
    if (!job) return bad(404, 'notFound');
    const before = { ...emptyHandover(), ...work.handover };
    const flow = handoverFlow(job, floor, now, before);
    const rule = { recordCounting, recordDamage, dispatch: recordDispatch }[action];
    const form = args.form ?? {};
    if (action === 'dispatch') {
      const { rows: [p] } = await db.query('select id from people where id = $1 and active', [form.sentBy]);
      if (!p) return bad(400, 'invalid');
    }
    const after = rule(before, flow, form, now, by);
    for (const [itemId, c] of Object.entries(after.counts?.[job.billNo] ?? {})) {
      if (c !== before.counts?.[job.billNo]?.[itemId]) {
        await db.query('insert into arrival_counts (item_id, counted, checked_by, at, by) values ($1,$2,$3,$4,$5)', [itemId, c.counted, c.checkedBy.slice(0, 60), at, by]);
      }
    }
    for (const r of added(after.ready, before.ready)) {
      await db.query('insert into ready_batches (id, bill_no, checked_by, at, by) values ($1,$2,$3,$4,$5)', [r.id, job.billNo, r.checkedBy ?? null, at, by]);
      for (const [item, qty] of Object.entries(r.items)) await db.query('insert into ready_lines (batch_id, item_id, qty) values ($1,$2,$3)', [r.id, item, qty]);
    }
    for (const d of added(after.dispatches, before.dispatches)) {
      await db.query('insert into dispatches (id, bill_no, sent_on, sent_by, received_by, phone, at, by) values ($1,$2,$3,$4,$5,$6,$7,$8)',
        [d.id, job.billNo, d.date, d.sentBy, d.receivedBy, d.phone, at, by]);
      for (const [item, qty] of Object.entries(d.items)) await db.query('insert into dispatch_lines (dispatch_id, item_id, qty) values ($1,$2,$3)', [d.id, item, qty]);
    }
    for (const d of added(after.damages, before.damages)) {
      await db.query('insert into damages (id, bill_no, item_id, pieces, reason, checked_by, tailor_id, note, at, by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
        [d.id, job.billNo, d.itemId, d.pieces, d.reason, d.checkedBy.slice(0, 60), d.tailorId, d.note || null, at, by]);
    }
    return done('delivery', job.billNo);
  } catch (e) {
    if (e.code) throw e; // a database error is not the user's mistake
    return bad(400, 'invalid');
  }
}
