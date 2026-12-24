// Settings and people on the server. The database is read into the shape the app's rules use, the app's
// own rule makes the change, and only what changed is written back.
import { applySetup } from '../src/admin/setupActions.js';
import { people, floorColumns, DEFAULT_LISTS, LIST_KEYS } from '../src/shared/settings.js';
import { newRecoveryCode, normaliseCode } from '../src/shared/ownerRecovery.js';
import { hashSecret } from './secrets.js';
import { audit, tx } from './db.js';
import { ensureItem, writeReceipt } from './work.js';

const who = (s) => ({ personId: s.person.id, sessionId: s.sessionId });

export async function loadSetup(db) {
  const all = async (sql) => (await db.query(sql)).rows;
  const persons = await all(`select p.*, c.person_id is not null as has_pin from people p left join credentials c on c.person_id = p.id
                              where p.role <> 'admin' order by p.id`);
  const machines = await all('select * from machines order by col, position, id');
  const live = machines.filter((m) => !m.retired_at);
  const { rows: [saved] } = await db.query("select value from factory_settings where key = 'columns'");
  const { rows: [oil] } = await db.query("select value from factory_settings where key = 'oilTopupMl'");
  const { rows: [unlock] } = await db.query("select value from factory_settings where key = 'unlockEntries'");
  const count = Math.max(saved?.value ?? 3, 1, ...live.map((m) => m.col + 1));
  const shifts = await all('select id, name, removed_at from shifts order by created_at, id');
  const listRows = await all('select list, value, removed_at from pick_lists order by id');
  const lists = Object.fromEntries(LIST_KEYS.map((k) => {
    const rows = listRows.filter((r) => r.list === k);
    // Never touched: start from the usual towel types, sizes and colours. Customers start empty.
    if (!rows.length) return [k, k === 'companies' ? [] : DEFAULT_LISTS[k]];
    return [k, rows.filter((r) => !r.removed_at).map((r) => r.value)];
  }));
  const items = await all('select * from stock_items order by added_at, key');
  const MEASURE = { pcs: 'count', kg: 'weight', m: 'length' };
  return {
    fromServer: true,
    stock: { min: Object.fromEntries(items.filter((i) => i.min_level != null).map((i) => [i.key, Number(i.min_level)])) },
    people: persons.map((p) => ({
      id: p.id, name: p.name, role: p.role, machine: p.home_machine, shiftId: p.shift_id ?? 'D', active: p.active, sample: false,
      joinedOn: p.joined_on ?? '', designation: p.designation ?? '', phone: p.phone, photo: p.photo, pin: p.has_pin,
      ...(p.monthly_salary_paise != null ? { salaryPaise: p.monthly_salary_paise } : {}),
      ...(p.daily_wage_paise != null ? { dailyWagePaise: p.daily_wage_paise } : {}),
    })),
    employees: [],
    log: [],
    settings: {
      columns: Array.from({ length: count }, (_, c) => live.filter((m) => m.col === c).map((m) => m.id)),
      unlockEntries: unlock?.value === true,
      oilTopupMl: oil?.value ?? null,
      retired: machines.filter((m) => m.retired_at).map((m) => m.id),
      shiftList: shifts.filter((s) => s.id !== 'D').map((s) => ({ id: s.id, name: s.name, startHour: 9, endHour: 18 })),
      shiftNames: Object.fromEntries(shifts.filter((s) => s.id === 'D').map((s) => ['D', s.name])),
      shiftsRemoved: shifts.filter((s) => s.removed_at).map((s) => s.id),
      shifts: (await all('select * from shift_timings')).map((t) => ({ shiftId: t.shift_id, from: t.valid_from, startHour: t.start_hour, endHour: t.end_hour, at: t.created_at.getTime() })),
      otLimits: (await all('select * from overtime_limits')).map((l) => ({ shiftId: l.shift_id, from: l.valid_from, hour: l.latest_hour, at: l.created_at.getTime() })),
      lists,
      stockCustom: items.filter((i) => i.key.startsWith('item:')).map((i) => ({ key: i.key, name: i.name, measure: MEASURE[i.unit], priceBy: i.price_by, ...(i.removed_at ? { removed: true } : {}) })),
      stockDefs: Object.fromEntries(items.map((i) => [i.key, { priceBy: i.price_by, ...(i.code ? { code: i.code } : {}), ...(i.key === 'thread' ? { unit: i.unit } : {}) }])),
    },
  };
}

// What each role may read. Only the admin gets phones, pay, photos, "Forgot PIN" requests and the recovery state.
export async function setupFor(db, session) {
  const s = await loadSetup(db);
  if (session.mode !== 'admin') {
    // A tailor needs only their own line; a supervisor needs everyone's names for the floor.
    if (session.mode === 'tailor') s.people = s.people.filter((p) => p.id === session.person.id);
    s.people = s.people.map(({ id, name, role, machine, shiftId, active, joinedOn, designation, sample }) => ({ id, name, role, machine, shiftId, active, joinedOn, designation, sample }));
    return s;
  }
  const { rows: reqs } = await db.query('select person_id, asked_at from pin_requests where decision is null order by asked_at');
  const { rows: [r] } = await db.query('select made_at, made_by, used_at from admin_recovery where admin_id = $1 and replaced_at is null order by id desc limit 1', [session.person.id]);
  return {
    ...s,
    pinRequests: reqs.map((x) => ({ id: x.person_id, at: x.asked_at.getTime(), status: 'open' })),
    recovery: r ? { createdAt: r.made_at.getTime(), createdBy: r.made_by, usedAt: r.used_at?.getTime() ?? null } : null,
  };
}

const changed = (a, b) => JSON.stringify(a) !== JSON.stringify(b);

async function writeMachines(db, before, after, by, at) {
  const was = floorColumns(before), is = floorColumns(after);
  if (!changed(was, is)) return;
  for (const [col, list] of is.entries()) {
    for (const [position, id] of list.entries()) {
      await db.query(`insert into machines (id, col, position, added_at, added_by) values ($1,$2,$3,$4,$5)
        on conflict (id) do update set col = $2, position = $3, retired_at = null, retired_by = null`, [id, col, position, at, by]);
    }
  }
  const gone = was.flat().filter((id) => !is.flat().includes(id));
  if (gone.length) await db.query('update machines set retired_at = $2, retired_by = $3 where id = any($1)', [gone, at, by]);
  await db.query(`insert into factory_settings (key, value, updated_at, updated_by) values ('columns', $1, $2, $3)
    on conflict (key) do update set value = $1, updated_at = $2, updated_by = $3`, [JSON.stringify(is.length), at, by]);
}

async function writePeople(db, before, after, by, at) {
  const old = new Map(people(before).map((p) => [p.id, p]));
  const assign = after.settings.assign ?? {};
  for (const p of people(after)) {
    const b = old.get(p.id);
    const machine = p.role === 'tailor' ? (assign[p.id] !== undefined ? assign[p.id] : p.machine ?? null) : null;
    const row = [p.id, p.name, p.role, p.designation || null, p.phone || null, p.joinedOn || null, p.shiftId ?? 'D', machine,
      p.dailyWagePaise ?? null, p.salaryPaise ?? null, p.active !== false, p.photo || null];
    const same = b && !changed(row, [b.id, b.name, b.role, b.designation || null, b.phone || null, b.joinedOn || null, b.shiftId ?? 'D',
      b.role === 'tailor' ? b.machine ?? null : null, b.dailyWagePaise ?? null, b.salaryPaise ?? null, b.active !== false, b.photo || null]);
    if (!same) {
      await db.query(`insert into people (id, name, role, designation, phone, joined_on, shift_id, home_machine, daily_wage_paise, monthly_salary_paise, active, photo, created_at, created_by)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
        on conflict (id) do update set name = $2, designation = $4, phone = $5, joined_on = $6, shift_id = $7, home_machine = $8,
          daily_wage_paise = $9, monthly_salary_paise = $10, active = $11, photo = $12`, [...row, at, by]);
    }
    const newPin = typeof p.pin === 'string' ? p.pin : null;
    if (newPin && p.role !== 'helper') {
      await db.query(`insert into credentials (person_id, pin_hash, set_at, set_by) values ($1,$2,$3,$4)
        on conflict (person_id) do update set pin_hash = $2, set_at = $3, set_by = $4`, [p.id, await hashSecret(newPin), at, by]);
      await db.query('delete from signin_tries where key = $1', [p.id]);
      await db.query("update pin_requests set decision = 'reset', decided_at = $2, decided_by = $3 where person_id = $1 and decision is null", [p.id, at, by]);
    }
    // A new PIN, or leaving: any phone still signed in as this person is signed out.
    if (b && (newPin || (b.active && p.active === false))) {
      await db.query("update sessions set ended_at = $2, ended_by = $3, end_reason = $4 where person_id = $1 and ended_at is null",
        [p.id, at, by, newPin ? 'pinReset' : 'endedByAdmin']);
    }
  }
}

async function writeUnlock(db, before, after, by, at) {
  if (!!before.settings.unlockEntries === !!after.settings.unlockEntries) return;
  await db.query(`insert into factory_settings (key, value, updated_at, updated_by) values ('unlockEntries', $1, $2, $3)
    on conflict (key) do update set value = $1, updated_at = $2, updated_by = $3`, [JSON.stringify(!!after.settings.unlockEntries), at, by]);
}

async function writeOilTopup(db, before, after, by, at) {
  if (before.settings.oilTopupMl === after.settings.oilTopupMl) return;
  await db.query(`insert into factory_settings (key, value, updated_at, updated_by) values ('oilTopupMl', $1, $2, $3)
    on conflict (key) do update set value = $1, updated_at = $2, updated_by = $3`, [JSON.stringify(after.settings.oilTopupMl), at, by]);
}

async function writeShifts(db, before, after, by, at) {
  const B = before.settings, A = after.settings;
  for (const s of (A.shiftList ?? []).filter((x) => !(B.shiftList ?? []).some((y) => y.id === x.id))) {
    await db.query('insert into shifts (id, name, created_at, created_by) values ($1,$2,$3,$4)', [s.id, s.name, at, by]);
    await db.query("insert into shift_timings (shift_id, valid_from, start_hour, end_hour, created_at, created_by) values ($1,'2000-01-01',$2,$3,$4,$5)", [s.id, s.startHour, s.endHour, at, by]);
  }
  for (const [id, name] of Object.entries(A.shiftNames ?? {})) {
    if (B.shiftNames?.[id] !== name) await db.query('update shifts set name = $2 where id = $1', [id, name]);
  }
  for (const id of (A.shiftsRemoved ?? []).filter((x) => !(B.shiftsRemoved ?? []).includes(x))) {
    await db.query('update shifts set removed_at = $2, removed_by = $3 where id = $1', [id, at, by]);
  }
  const fresh = (key) => (A[key] ?? []).filter((x) => !(B[key] ?? []).some((y) => !changed(x, y)));
  for (const t of fresh('shifts')) {
    await db.query(`insert into shift_timings (shift_id, valid_from, start_hour, end_hour, created_at, created_by) values ($1,$2,$3,$4,$5,$6)
      on conflict (shift_id, valid_from) do update set start_hour = $3, end_hour = $4, created_at = $5, created_by = $6`,
    [t.shiftId ?? 'D', t.from, t.startHour, t.endHour, at, by]);
  }
  for (const l of fresh('otLimits')) {
    await db.query(`insert into overtime_limits (shift_id, valid_from, latest_hour, created_at, created_by) values ($1,$2,$3,$4,$5)
      on conflict (shift_id, valid_from) do update set latest_hour = $3, created_at = $4, created_by = $5`, [l.shiftId, l.from, l.hour, at, by]);
  }
}

async function writeLists(db, before, after, by, at) {
  for (const k of LIST_KEYS) {
    const was = before.settings.lists[k], is = after.settings.lists[k];
    if (!changed(was, is)) continue;
    const { rows: [{ n }] } = await db.query('select count(*)::int as n from pick_lists where list = $1', [k]);
    // The first change to a list also saves the usual values it started from.
    const add = n === 0 ? is : is.filter((v) => !was.includes(v));
    for (const v of add) await db.query('insert into pick_lists (list, value, added_at, added_by) values ($1,$2,$3,$4)', [k, v, at, by]);
    for (const v of was.filter((x) => !is.includes(x))) {
      // A removed value must leave a row, or an emptied list would fill up with the usual values again.
      const { rowCount } = await db.query('update pick_lists set removed_at = $3, removed_by = $4 where list = $1 and value = $2 and removed_at is null', [k, v, at, by]);
      if (!rowCount) await db.query('insert into pick_lists (list, value, added_at, added_by, removed_at, removed_by) values ($1,$2,$3,$4,$3,$4)', [k, v, at, by]);
    }
  }
}

// Stock items (code, price per 1 or dozen, thread unit, minimum, the owner's own items) and receipts.
async function writeStock(db, before, after, by, at) {
  const B = before.settings, A = after.settings;
  const custom = (s, key) => (s.stockCustom ?? []).find((c) => c.key === key);
  const keys = new Set([
    ...Object.keys(A.stockDefs ?? {}).filter((k) => changed(B.stockDefs?.[k], A.stockDefs[k])),
    ...(A.stockCustom ?? []).filter((c) => changed(custom(B, c.key), c)).map((c) => c.key),
    ...Object.keys(after.stock?.min ?? {}).filter((k) => changed(before.stock?.min?.[k], after.stock.min[k])),
  ]);
  for (const key of keys) {
    const gone = custom(A, key)?.removed;
    if (!gone) {
      const it = await ensureItem(db, after, key, by);
      await db.query('update stock_items set price_by = $2, code = $3, unit = $4, min_level = $5 where key = $1',
        [key, it.priceBy, it.code || null, it.unit, after.stock?.min?.[key] ?? null]);
    } else await db.query('update stock_items set removed_at = $2 where key = $1', [key, at]);
  }
  for (const r of after.stock?.receipts ?? []) await writeReceipt(db, after, r, by);
}

export async function changeSetup(db, session, { action, args }, now) {
  const by = session.person.id, at = new Date(now);
  if (action === 'declinePinReset') {
    await db.query("update pin_requests set decision = 'notNow', decided_at = $2, decided_by = $3 where person_id = $1 and decision is null", [String(args.id), at, by]);
    await audit(db, { ...who(session), action, entity: 'person', entityId: String(args.id) });
    return { status: 200, body: { ok: true } };
  }
  const before = await loadSetup(db);
  let after;
  try {
    after = applySetup(before, action, args, now, by); // the app's rule decides whether this is allowed
  } catch {
    return { status: 400, body: { code: 'invalid' } };
  }
  await writeMachines(db, before, after, by, at);
  await writeUnlock(db, before, after, by, at);
  await writeOilTopup(db, before, after, by, at);
  await writeShifts(db, before, after, by, at);
  await writePeople(db, before, after, by, at);
  await writeLists(db, before, after, by, at);
  await writeStock(db, before, after, by, at);
  // PINs and photos never go into the change log.
  const entry = after.log.at(-1) ?? { action };
  const { pin, photo, ...safe } = { ...entry };
  await audit(db, { ...who(session), action: String(entry.action ?? action).slice(0, 40), entity: 'setup', after: safe });
  return { status: 200, body: { ok: true } };
}

// The admin's one-time recovery code: shown once to print, only its scrambled form is kept.
export async function makeRecoveryCode(pool, session, now) {
  const code = newRecoveryCode();
  const hash = await hashSecret(normaliseCode(code));
  await tx(pool, async (db) => {
    const at = new Date(now);
    await db.query('update admin_recovery set replaced_at = $2 where admin_id = $1 and used_at is null and replaced_at is null', [session.person.id, at]);
    await db.query('insert into admin_recovery (admin_id, code_hash, made_at, made_by) values ($1,$2,$3,$4)', [session.person.id, hash, at, session.person.id]);
    await audit(db, { ...who(session), action: 'newRecoveryCode', entity: 'person', entityId: session.person.id });
  });
  return { code, createdAt: now };
}
