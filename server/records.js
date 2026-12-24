// Attendance and expenses on the server. Read into the shape the screens use; changes go through the app's rules.
import { markRegister } from '../src/shared/register.js';
import { setAttendance, dateKey } from '../src/shared/attendance.js';
import { startStaffShift, endStaffShift, staffShiftKey } from '../src/shared/staffShift.js';
import { validateExpense } from '../src/shared/expenses.js';
import { shiftHours } from '../src/tailor/rules.js';
import { advance } from '../src/tailor/state.js';
import { loadSetup } from './setup.js';
import { audit } from './db.js';

export const ATTENDANCE_DAYS = 92; // how far back the screens can look
const H = 3600000;
const ms = (d) => d?.getTime() ?? null;
const bad = (status, code) => ({ status, body: { code } });

// Each tailor's day from their own Start and End: in, out and time worked, by the date the shift started.
async function tailorDays(db, from, now, tailorId = null) {
  const mine = 'work_date >= $1 and ($2::text is null or tailor_id = $2)';
  const { rows } = await db.query(`select * from tailor_shifts where ${mine} order by work_date, started_at`, [from, tailorId]);
  const all = async (sql) => (await db.query(sql, [from, tailorId])).rows;
  const days = `select id from tailor_shifts where ${mine}`;
  const slots = await all(`select * from hour_slots where tailor_shift_id in (${days}) order by starts_at, id`);
  const pauses = await all(`select * from work_pauses where tailor_shift_id in (${days}) order by since`);
  const slotsOf = Map.groupBy(slots, (s) => s.tailor_shift_id), pausesOf = Map.groupBy(pauses, (p) => p.tailor_shift_id);
  const out = {};
  for (const r of rows) {
    const mine = pausesOf.get(r.id) ?? [];
    const open = mine.find((p) => !p.until);
    // Hours follow the clock even when the phone has not checked in since (nothing is saved here).
    const { shift } = advance({ shift: {
      startedAt: ms(r.started_at), endedAt: ms(r.ended_at), ending: r.ending, afterHours: r.after_hours,
      schedule: { startHour: r.start_hour, endHour: r.end_hour },
      pause: open ? { since: ms(open.since) } : null,
      pauses: mine.filter((p) => p.until).map((p) => ({ since: ms(p.since), until: ms(p.until) })),
      slots: (slotsOf.get(r.id) ?? []).map((s) => ({
        id: s.id, startsAt: ms(s.starts_at), endsAt: ms(s.ends_at), closedAt: ms(s.closed_at), status: s.status, overtime: s.overtime,
      })),
    } }, now);
    // Not signed out an hour after the last hour they had (shift or overtime): that hour's end is the out time (BR-14).
    const last = Math.max(ms(r.shift_end), ...shift.slots.map((x) => x.endsAt));
    const forgot = !shift.endedAt && now >= last + H;
    const end = shift.endedAt ?? (forgot ? last : null);
    const { totalMs, workingMs } = shiftHours({ ...shift, endedAt: end }, now);
    const day = (out[r.work_date] ??= {});
    const prev = day[r.tailor_id];
    day[r.tailor_id] = {
      present: true, in: prev?.in ?? shift.startedAt, out: end, outAuto: forgot,
      totalMs: (prev?.totalMs ?? 0) + totalMs, workingMs: (prev?.workingMs ?? 0) + workingMs,
    };
  }
  return out;
}

const byDay = (rows, make) => {
  const out = {};
  for (const r of rows) {
    const day = (out[r.work_date] ??= {});
    day[r.person_id] = make(r, day[r.person_id]);
  }
  return out;
};

async function attendanceRecords(db, from) {
  const all = async (sql) => (await db.query(sql, [from])).rows;
  return {
    staffShifts: byDay(await all('select * from staff_shifts where work_date >= $1'), (r) => ({
      in: ms(r.in_at), out: ms(r.out_at), ...(r.restarts.length ? { restarts: r.restarts.map(ms) } : {}),
    })),
    register: byDay(await all('select * from register_marks where work_date >= $1 order by id'), (r, old) => ({
      present: r.present, at: ms(r.at), by: r.by,
      history: old ? [...old.history, { present: old.present, at: old.at, by: old.by }] : [],
    })),
    attendance: byDay(await all('select * from attendance_fixes where work_date >= $1 order by id'), (r, old) => {
      const { history, ...was } = old ?? { history: [] };
      return { present: r.present, in: r.in_time, out: r.out_time, note: r.note ?? '', by: r.by, at: ms(r.at), history: old ? [...history, was] : [] };
    }),
  };
}

async function expenseRecords(db) {
  const { rows } = await db.query('select * from expenses order by from_date, id');
  return {
    expenses: rows.map((e) => ({ id: e.id, type: e.type, amountPaise: Number(e.amount_paise), from: e.from_date, to: e.to_date, note: e.note ?? '', at: ms(e.at), by: e.by })),
    expensesCancelled: Object.fromEntries(rows.filter((e) => e.cancelled_at).map((e) => [e.id, { at: ms(e.cancelled_at), by: e.cancelled_by }])),
  };
}

// Each day's entry lines, added up per tailor, stitch, rate and item: what pay is worked out from.
// { date: { tailorId: [lines] } }. approved is null while a line waits for the supervisor.
async function pieceLines(db, from, tailorId = null) {
  const { rows } = await db.query(
    `select d.work_date, d.tailor_id, l.stitch, l.rate_paise, l.bill_no, l.item_id,
            sum(l.qty)::int as qty, sum(l.approved)::int as approved, sum(l.returned)::int as returned
       from piece_lines l join hour_slots s on s.id = l.slot_id join tailor_shifts d on d.id = s.tailor_shift_id
      where d.work_date >= $1 and ($2::text is null or d.tailor_id = $2)
      group by d.work_date, d.tailor_id, l.stitch, l.rate_paise, l.bill_no, l.item_id, (l.approved is null)`, [from, tailorId]);
  const out = {};
  for (const r of rows) {
    ((out[r.work_date] ??= {})[r.tailor_id] ??= []).push({
      stitch: r.stitch, ratePaise: r.rate_paise, billNo: r.bill_no, itemId: r.item_id, qty: r.qty, approved: r.approved, returned: r.returned,
    });
  }
  return out;
}

// A tailor's own earlier days: last completed month, and the last 7 days before today.
// Earnings = approved pieces × the rate saved on each entry (the same rule as the app).
export async function myHistory(db, tailorId, now) {
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const monthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const monthEnd = new Date(today.getFullYear(), today.getMonth(), 1);
  const from = dateKey(monthStart.getTime());
  const worked = await tailorDays(db, from, now, tailorId);
  const lines = await pieceLines(db, from, tailorId);
  const dayOf = (date) => {
    const key = dateKey(date);
    const mine = lines[key]?.[tailorId] ?? [];
    const sum = (f) => mine.reduce((a, l) => a + (f(l) ?? 0), 0);
    return {
      date, present: !!worked[key]?.[tailorId] || mine.length > 0, workingMs: worked[key]?.[tailorId]?.workingMs ?? 0,
      bills: [...new Set(mine.map((l) => l.billNo))],
      submitted: sum((l) => l.qty), approved: sum((l) => l.approved), returned: sum((l) => l.returned),
      earningsPaise: sum((l) => (l.approved ?? 0) * l.ratePaise),
    };
  };
  const back = (n) => { const d = new Date(today); d.setDate(d.getDate() - n); return d.getTime(); };
  const month = [];
  for (const d = new Date(monthStart); d < monthEnd; d.setDate(d.getDate() + 1)) month.push(dayOf(d.getTime()));
  const inMonth = month.filter((x) => x.present);
  const total = (k) => inMonth.reduce((a, x) => a + x[k], 0);
  return {
    lastMonth: { monthStart: monthStart.getTime(), daysWorked: inMonth.length, approved: total('approved'), returned: total('returned'), earningsPaise: total('earningsPaise') },
    days: [1, 2, 3, 4, 5, 6, 7].map((n) => ({ daysAgo: n, ...dayOf(back(n)) })),
  };
}

const firstDay = (now) => { const d = new Date(now); d.setDate(d.getDate() - ATTENDANCE_DAYS); return dateKey(d.getTime()); };

// The supervisor reads attendance; only the admin also reads expenses.
// When each person signed in to the app and out of it (client, 24 Dec). A session that was never signed
// out of (browser closed, left idle) has no out time: the moment it expired is not when they left.
async function signIns(db, from) {
  const { rows } = await db.query(`select person_id, started_at, ended_at, end_reason from sessions
    where started_at >= $1 and mode <> 'admin' order by started_at`, [from]);
  return rows.map((s) => ({ id: s.person_id, in: s.started_at.getTime(), out: s.end_reason && s.end_reason !== 'idle' ? s.ended_at.getTime() : null }));
}

export async function recordsFor(db, session, now) {
  const from = firstDay(now);
  return {
    ...(await attendanceRecords(db, from)),
    tailorDays: await tailorDays(db, from, now),
    // Pay figures and expenses are for the admin only.
    ...(session.mode === 'admin' ? { pieces: await pieceLines(db, from), signIns: await signIns(db, from), ...(await expenseRecords(db)) } : {}),
  };
}

export async function changeRecords(db, session, { action, args }, now) {
  const by = session.person.id, at = new Date(now);
  const log = (entity, entityId, after) => audit(db, { personId: by, sessionId: session.sessionId, action, entity, entityId, after });
  const ok = { status: 200, body: { ok: true } };

  // The supervisor's own Start and End, at the server's time.
  if (action === 'startShift' || action === 'endShift') {
    if (session.mode !== 'supervisor') return bad(403, 'noAccess');
    const setup = await loadSetup(db);
    const me = setup.people.find((p) => p.id === by);
    const key = staffShiftKey(now, me?.shiftId ?? 'D', setup);
    const rec = (await attendanceRecords(db, key)).staffShifts;
    let next;
    try { next = action === 'startShift' ? startStaffShift(rec, key, by, now) : endStaffShift(rec, key, by, now); } catch { return bad(400, 'invalid'); }
    const s = next[key][by];
    await db.query(`insert into staff_shifts (work_date, person_id, in_at, out_at, restarts) values ($1,$2,$3,$4,$5)
      on conflict (work_date, person_id) do update set out_at = $4, restarts = $5`,
    [key, by, new Date(s.in), s.out ? new Date(s.out) : null, (s.restarts ?? []).map((t) => new Date(t))]);
    await log('attendance', `${key} ${by}`, { in: s.in, out: s.out });
    return ok;
  }

  if (action === 'markRegister' || action === 'setAttendance') {
    const { date, id } = args;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '') || date > dateKey(now) || date < firstDay(now)) return bad(400, 'invalid');
    const { rows: [p] } = await db.query("select role from people where id = $1 and role <> 'admin'", [id]);
    // Nobody marks or corrects their own attendance; a supervisor's is for the admin.
    if (!p || id === by) return bad(400, 'invalid');
    if (session.mode !== 'admin' && p.role === 'supervisor') return bad(403, 'noAccess');
    const rec = await attendanceRecords(db, date);
    if (action === 'markRegister') {
      let next;
      try { next = markRegister(rec.register, date, id, !!args.present, now, by); } catch { return bad(400, 'invalid'); }
      if (next !== rec.register) {
        await db.query('insert into register_marks (work_date, person_id, present, at, by) values ($1,$2,$3,$4,$5)', [date, id, !!args.present, at, by]);
        await log('attendance', `${date} ${id}`, { present: !!args.present });
      }
      return ok;
    }
    let entry;
    try { entry = setAttendance(rec.attendance, date, id, args.form ?? {}, null, now, by)[date][id]; } catch { return bad(400, 'invalid'); }
    await db.query('insert into attendance_fixes (work_date, person_id, present, in_time, out_time, note, at, by) values ($1,$2,$3,$4,$5,$6,$7,$8)',
      [date, id, entry.present, entry.in, entry.out, entry.note || null, at, by]);
    await log('attendance', `${date} ${id}`, { present: entry.present, in: entry.in, out: entry.out });
    return ok;
  }

  if (session.mode !== 'admin') return bad(403, 'noAccess');
  if (action === 'addExpense') {
    const f = args.form ?? {};
    if (Object.keys(validateExpense(f, await loadSetup(db))).length) return bad(400, 'invalid');
    const id = `EX-${now}`;
    const paise = Math.round(Number(f.amount) * 100);
    await db.query('insert into expenses (id, type, amount_paise, from_date, to_date, note, at, by) values ($1,$2,$3,$4,$5,$6,$7,$8)',
      [id, f.type, paise, f.from, f.to, String(f.note ?? '').trim() || null, at, by]);
    await log('expense', id, { type: f.type, amountPaise: paise });
    return ok;
  }
  if (action === 'cancelExpense') {
    const { rowCount } = await db.query('update expenses set cancelled_at = $2, cancelled_by = $3 where id = $1 and cancelled_at is null', [args.id, at, by]);
    if (!rowCount) return bad(400, 'invalid');
    await log('expense', String(args.id), {});
    return ok;
  }
  return bad(400, 'invalid');
}
