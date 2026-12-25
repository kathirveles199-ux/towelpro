// The tailor's day on the server. It runs the tailor screen's own rules (src/tailor/state.js) on the saved
// day, so the two cannot differ. The time is the server's clock and the rate is the order's: a phone sends neither.
import { randomUUID } from 'node:crypto';
import { reducer, advance } from '../src/tailor/state.js';
import { validateLine, rateFor, runningSlot, canCorrect } from '../src/tailor/rules.js';
import { shiftAt, shiftOnDay, shiftList } from '../src/shared/settings.js';
import { validateAmount } from '../src/supervisor/stage2.js';
import { loadStore } from './orders.js';
import { jobsForSlot, hourWaits, activeJobs } from '../src/shared/orders.js';
import { machineAt, todaysMoves } from '../src/shared/machines.js';
import { audit } from './db.js';

const ms = (d) => (d ? d.getTime() : null);
const at = (t) => (t == null ? null : new Date(t));

// The shifts and their timings, in the shape the app's rules read.
async function shiftStore(db) {
  const { rows: shifts } = await db.query("select id, name from shifts where removed_at is null and id <> 'D'");
  const { rows: times } = await db.query('select shift_id, valid_from, start_hour, end_hour, created_at from shift_timings');
  const { rows: limits } = await db.query('select shift_id, valid_from, latest_hour, created_at from overtime_limits');
  return {
    settings: {
      otLimits: limits.map((l) => ({ shiftId: l.shift_id, from: l.valid_from, hour: l.latest_hour, at: l.created_at.getTime() })),
      shiftList: shifts.map((s) => ({ ...s, startHour: 9, endHour: 18 })),
      shifts: times.map((t) => ({ shiftId: t.shift_id, from: t.valid_from, startHour: t.start_hour, endHour: t.end_hour, at: t.created_at.getTime() })),
    },
  };
}

export async function loadMoves(db, now) {
  const { rows } = await db.query('select * from machine_moves order by at, id');
  return todaysMoves(rows.map((m) => ({
    at: m.at.getTime(), by: m.by, a: { tailorId: m.tailor_a, from: m.from_a, to: m.to_a }, b: { tailorId: m.tailor_b, from: m.from_b, to: m.to_b },
  })), now);
}
// The machine a tailor is on now: their own, unless the supervisor changed it today.
export async function machineNow(db, tailorId, now) {
  const { rows: [p] } = await db.query('select home_machine from people where id = $1', [tailorId]);
  return machineAt(tailorId, p.home_machine, await loadMoves(db, now));
}

// Who approved a line: { id, name, designation, role }, or null. `ap` = people joined on approved_by.
export const APPROVER = "case when ap.id is not null then json_build_object('id', ap.id, 'name', ap.name, 'designation', ap.designation, 'role', ap.role) end as approver";

// The tailor's day that is not closed yet: { rowId, state: { shift, alerts } }.
// `closedOn` (the supervisor's floor): also a day already closed, if it started on that date.
export async function loadDay(db, tailorId, closedOn = null) {
  const { rows: [r] } = await db.query(
    'select * from tailor_shifts where tailor_id = $1 and (closed_at is null or work_date = $2) order by closed_at desc nulls first limit 1', [tailorId, closedOn]);
  if (!r) return { rowId: null, state: { tailorId, shift: null, alerts: [] } };
  const all = async (sql) => (await db.query(sql, [r.id])).rows;
  const mine = 'slot_id in (select id from hour_slots where tailor_shift_id = $1)';
  const slots = await all('select * from hour_slots where tailor_shift_id = $1 order by starts_at, id');
  const lines = await all(`select l.*, ${APPROVER} from piece_lines l left join people ap on ap.id = l.approved_by where l.${mine} order by l.slot_id, l.line_no`);
  const maint = await all(`select * from maint_logs where ${mine} order by at, id`);
  const pauses = await all('select * from work_pauses where tailor_shift_id = $1 order by since');
  const alerts = await all('select * from machine_alerts where tailor_shift_id = $1 order by at desc, id');
  const open = pauses.find((p) => !p.until);
  const shift = {
    date: r.work_date, shiftId: r.shift_id, schedule: { startHour: r.start_hour, endHour: r.end_hour },
    shiftStart: ms(r.shift_start), shiftEnd: ms(r.shift_end), otEnd: ms(r.ot_end), startedAt: ms(r.started_at),
    endRequestedAt: ms(r.end_requested_at), endedAt: ms(r.ended_at), ending: r.ending, afterHours: r.after_hours,
    pause: open ? { since: ms(open.since), reason: open.reason } : null,
    pauses: pauses.filter((p) => p.until).map((p) => ({ since: ms(p.since), until: ms(p.until), reason: p.reason })),
    slots: slots.map((s) => ({
      id: s.id, startsAt: ms(s.starts_at), endsAt: ms(s.ends_at), closedAt: ms(s.closed_at), overtime: s.overtime, partial: s.partial,
      status: s.status, submittedAt: ms(s.submitted_at),
      lines: lines.filter((l) => l.slot_id === s.id).map((l) => ({
        id: l.id, billNo: l.bill_no, itemId: l.item_id, stitch: l.stitch, colour: l.colour, qty: l.qty,
        ratePaise: l.rate_paise, approved: l.approved, returned: l.returned, approvedBy: l.approver,
      })),
      maint: maint.filter((m) => m.slot_id === s.id).map((m) => ({ id: m.id, kind: m.kind, amount: Number(m.amount), ...(m.unit ? { unit: m.unit } : {}), ...(m.machine_id ? { machine: m.machine_id } : {}), at: ms(m.at) })),
    })),
  };
  return { rowId: r.id, state: { tailorId, shift, alerts: alerts.map((a) => ({ id: a.id, kind: a.kind, at: ms(a.at), status: a.status, slotId: a.slot_id, closedAt: ms(a.closed_at), leftMachine: a.left_machine })) } };
}

// The admin's switch: may tailors correct today's saved hours?
const entriesUnlocked = async (db) => (await db.query("select value from factory_settings where key = 'unlockEntries'")).rows[0]?.value === true;

// Write what the rules changed. Pieces and maintenance logs are only ever added; a correction first removes
// the hour's unapproved lines and leaves the old ones in the audit log.
export async function saveDay(db, tailorId, rowId, state, machine) {
  const s = state.shift;
  if (!s) return;
  const id = rowId ?? `SH-${randomUUID()}`;
  await db.query(
    `insert into tailor_shifts (id, tailor_id, work_date, shift_id, start_hour, end_hour, shift_start, shift_end, ot_end, started_at, end_requested_at, ended_at, ending, after_hours)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
     on conflict (id) do update set end_requested_at = $11, ended_at = $12, ending = $13, after_hours = $14`,
    [id, tailorId, s.date, s.shiftId, s.schedule.startHour, s.schedule.endHour, at(s.shiftStart), at(s.shiftEnd), at(s.otEnd), at(s.startedAt), at(s.endRequestedAt), at(s.endedAt), s.ending, s.afterHours]);
  // Finished hours first, so the one new running hour never meets the old one.
  for (const sl of [...s.slots].sort((a, b) => (a.status === 'running') - (b.status === 'running'))) {
    await db.query(
      `insert into hour_slots (id, tailor_shift_id, starts_at, ends_at, closed_at, overtime, partial, status, submitted_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       on conflict (id) do update set closed_at = $5, partial = $7, status = $8, submitted_at = $9`,
      [sl.id, id, at(sl.startsAt), at(sl.endsAt), at(sl.closedAt), sl.overtime, !!sl.partial, sl.status, at(sl.submittedAt)]);
    for (const [n, l] of sl.lines.entries()) {
      await db.query('insert into piece_lines (id, slot_id, line_no, bill_no, item_id, stitch, colour, qty, rate_paise) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) on conflict (id) do nothing',
        [l.id, sl.id, n + 1, l.billNo, l.itemId, l.stitch, l.colour, l.qty, l.ratePaise]);
    }
    for (const m of sl.maint) {
      await db.query('insert into maint_logs (id, slot_id, kind, amount, unit, at, machine_id) values ($1,$2,$3,$4,$5,$6,$7) on conflict (id) do nothing',
        [m.id, sl.id, m.kind, m.amount, m.unit ?? null, at(m.at), machine ?? null]);
    }
  }
  for (const p of [...s.pauses, ...(s.pause ? [s.pause] : [])]) {
    await db.query('insert into work_pauses (tailor_shift_id, since, until, reason) values ($1,$2,$3,$4) on conflict (tailor_shift_id, since) do update set until = $3',
      [id, at(p.since), at(p.until), p.reason]);
  }
  for (const a of state.alerts) {
    await db.query(
      `insert into machine_alerts (id, tailor_id, tailor_shift_id, slot_id, machine_id, kind, at, status, closed_at, left_machine)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       on conflict (id) do update set status = $8, closed_at = $9, left_machine = $10`,
      [a.id, tailorId, id, a.slotId ?? null, machine, a.kind, at(a.at), a.status, at(a.closedAt), !!a.leftMachine]);
  }
}

const no = (code, status = 409) => ({ error: { status, body: { code } } });
const working = (s) => s && !s.endedAt && !s.ending;

// Each action: check it is allowed now, then run the screen's rule. Returns the new state, or { error }.
const ACTIONS = {
  async start({ db, state, now }) {
    if (state.shift) return no('alreadyStarted');
    const { rows: [p] } = await db.query('select shift_id from people where id = $1', [state.tailorId]);
    const shiftId = p.shift_id ?? 'D';
    const occ = shiftAt(now, shiftId, await shiftStore(db));
    return reducer(state, { type: 'START_SHIFT', now, shiftId, schedule: { startHour: occ.startHour, endHour: occ.endHour } });
  },
  async overtime({ db, state, now }) {
    const s = state.shift;
    if (!s || s.endedAt) return no('notWorking');
    const { otEnd } = shiftOnDay(s.shiftStart, s.shiftId, await shiftStore(db)); // the owner's current timings
    const next = reducer(state, { type: 'ADD_OVERTIME', now, otEnd });
    return next.shift.slots.length > s.slots.length ? next : no('overtimeClosed');
  },
  pause({ state, now }) {
    if (!working(state.shift) || state.shift.pause || !runningSlot(state.shift)) return no('notAllowed');
    return reducer(state, { type: 'PAUSE', reason: 'break', now });
  },
  resume({ state, now }) {
    if (!state.shift?.pause || state.shift.pause.reason === 'repair') return no('notAllowed'); // a repair ends when it is fixed
    return reducer(state, { type: 'RESUME', now });
  },
  alert({ state, now, body }) {
    if (!working(state.shift) || !runningSlot(state.shift)) return no('notWorking');
    if (state.alerts.some((a) => a.status === 'open' && a.kind === body.kind)) return no('alreadyRaised');
    const next = reducer(state, { type: 'RAISE_ALERT', kind: body.kind, now });
    return body.kind === 'needle' ? reducer(next, { type: 'LOG_MAINT', kind: 'needle', amount: 1, now }) : next;
  },
  maint({ state, now, body }) {
    if (!working(state.shift) || !runningSlot(state.shift)) return no('notWorking');
    const { kind, amount, unit } = body;
    const units = { thread: ['kg', 'm'], oil: ['ml'] }[kind] ?? [undefined];
    if (!units.includes(unit) || !(amount > 0 && amount <= 100000) || (unit === 'm' && !Number.isInteger(amount))) return no('invalid', 400);
    if (kind === 'oil' && validateAmount('oil', amount, 'ml')) return no('invalid', 400);
    return reducer(state, { type: 'LOG_MAINT', kind, amount, ...(unit ? { unit } : {}), now });
  },
  end({ state, now }) {
    if (!working(state.shift)) return no('notWorking');
    return reducer(state, { type: 'END_SHIFT', now });
  },
  async entry({ db, state, now, body, slotId, session }) {
    const slot = state.shift?.slots.find((x) => x.id === slotId);
    if (!slot) return no('notFound', 404);
    const correcting = canCorrect(slot, state.shift, now, await entriesUnlocked(db));
    if (slot.status !== 'due' && !correcting) return no('notDue');
    const store = await loadStore(db);
    const open = jobsForSlot(store.jobOrders, activeJobs(store.jobOrders, store.activeBills), slot);
    if (hourWaits(open, state.shift.ending && !correcting)) return no('noOrder');
    // With an order to enter on, the hour needs a line (0 pieces is allowed); a closing shift with none saves it empty.
    if ((open.length || correcting) && !body.lines.length) return no('needLine', 400); // a correction never just wipes the hour
    const lines = [], errors = [];
    for (const l of body.lines) {
      const job = open.find((j) => j.billNo === l.billNo);
      errors.push(job ? validateLine(l, job) : { billNo: 'chooseOrder' });
      lines.push({ billNo: l.billNo, itemId: l.itemId, stitch: l.stitch, colour: l.colour, qty: l.qty, ratePaise: job && rateFor(job, l.stitch, l.itemId) });
    }
    if (errors.some((e) => Object.keys(e).length)) return { error: { status: 400, body: { code: 'invalid', errors } } };
    if (correcting) {
      await db.query('delete from piece_lines where slot_id = $1 and approved is null', [slotId]);
      await audit(db, { personId: state.tailorId, sessionId: session.sessionId, action: 'correctHour', entity: 'hourSlot', entityId: slotId, before: slot.lines, after: lines });
    }
    return reducer(state, { type: 'SUBMIT_SLOT', slotId, lines, now });
  },
};

// Who is signed in, their shift's timings and the factory PC's time, so the phone needs no settings of its own.
async function view(db, tailorId, state, machine, now) {
  const store = await shiftStore(db);
  const { rows: [p] } = await db.query('select p.name, p.home_machine, p.shift_id, s.name as shift_name from people p left join shifts s on s.id = p.shift_id where p.id = $1', [tailorId]);
  const shiftId = p.shift_id ?? 'D';
  const occ = shiftAt(now, shiftId, store);
  const many = shiftList(store).length > 1;
  let { shift } = state;
  // The last time overtime is allowed follows the owner's current timings.
  if (shift && !shift.endedAt && shift.shiftStart != null) shift = { ...shift, otEnd: shiftOnDay(shift.shiftStart, shift.shiftId, store).otEnd };
  return {
    shift, alerts: state.alerts, machine, now, unlocked: await entriesUnlocked(db),
    me: { id: tailorId, name: p.name, machine: p.home_machine, shiftId, shiftName: many ? p.shift_name : null, schedule: { startHour: occ.startHour, endHour: occ.endHour } },
  };
}

// Runs inside one transaction (see `once`): read the day, move the clock on, act, save.
export async function tailorDay(db, session, now, action = null, { body = {}, slotId } = {}) {
  const tailorId = session.person.id;
  const { rowId, state: saved } = await loadDay(db, tailorId);
  const state = advance(saved, now);
  const machine = await machineNow(db, tailorId, now);
  if (action === 'close') {
    if (!state.shift?.endedAt) return { status: 409, body: { code: 'notEnded' } };
    await saveDay(db, tailorId, rowId, state, machine);
    await db.query('update tailor_shifts set closed_at = $2 where id = $1', [rowId, at(now)]);
    return { status: 200, body: await view(db, tailorId, { shift: null, alerts: [] }, machine, now) };
  }
  const next = action ? await ACTIONS[action]({ db, state, now, body, slotId, session }) : state;
  if (next.error) {
    await saveDay(db, tailorId, rowId, state, machine); // the clock still moved on
    return next.error;
  }
  await saveDay(db, tailorId, rowId, next, machine);
  if (action) await audit(db, { personId: tailorId, sessionId: session.sessionId, action: `day.${action}`, entity: 'person', entityId: tailorId, after: action === 'entry' ? { slotId, lines: body.lines } : body });
  return { status: 200, body: await view(db, tailorId, next, machine, now) };
}
