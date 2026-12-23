-- TOWEL PRO, step 5: the rest of the data model: attendance, stock and materials, parts, expenses,
-- counting, delivery and damage (23 Dec 2026). The shapes follow what the screens record today.
-- Facts are added, not overwritten; a cancelled or corrected fact stays. Creates tables only: no data.

alter table people add column photo text check (length(photo) <= 200000);   -- small picture from the employee form
alter table pick_lists drop constraint pick_lists_list_check;
alter table pick_lists add constraint pick_lists_list_check check (list in ('towelTypes', 'sizes', 'colours', 'companies', 'parts', 'expenses'));

-- ---------- Attendance (tailors' own Start and End are in tailor_shifts) ----------
-- Supervisors' own Start and End shift.
create table staff_shifts (
  work_date  date not null,
  person_id  text not null references people(id),
  in_at      timestamptz not null,
  out_at     timestamptz check (out_at >= in_at),
  restarts   timestamptz[] not null default '{}',
  primary key (work_date, person_id)
);
-- The supervisor's present / absent marks. The latest row counts. Nobody marks themselves.
create table register_marks (
  id         bigserial primary key,
  work_date  date not null,
  person_id  text not null references people(id),
  present    boolean not null,
  at         timestamptz not null,
  by         text not null check (by <> person_id)
);
create index register_marks_day on register_marks (work_date, person_id, id desc);
-- Corrections of times. The latest row counts; earlier ones are the history (BR-13).
create table attendance_fixes (
  id         bigserial primary key,
  work_date  date not null,
  person_id  text not null references people(id),
  present    boolean not null,
  in_time    text check (in_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  out_time   text check (out_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  note       text check (length(note) <= 120),
  at         timestamptz not null,
  by         text not null check (by <> person_id),
  check (present = (in_time is not null))
);
create index attendance_fixes_day on attendance_fixes (work_date, person_id, id desc);

-- ---------- Stock and materials ----------
-- Every item in the store. Built in: thread, bobbin, needle, oil_half, oil_one. 'part:<name>' = a machine part.
create table stock_items (
  key         text primary key check (length(key) <= 60),
  name        text not null check (length(name) between 1 and 40),
  kind        text not null check (kind in ('consumable', 'part')),
  unit        text not null check (unit in ('kg', 'm', 'pcs', 'bottles')),
  price_by    smallint not null default 1 check (price_by in (1, 12)),      -- price typed for 1 or a dozen
  min_level   numeric(10, 2) check (min_level >= 0),
  builtin     boolean not null default false,
  added_at    timestamptz not null default now(),
  added_by    text not null,
  removed_at  timestamptz
);
-- Stock received. unit_paise keeps fractions: Rs 100 a dozen is 833.33 paise each.
create table stock_receipts (
  id          text primary key,
  item_key    text not null references stock_items(key),
  qty         numeric(12, 2) not null check (qty > 0),
  unit        text not null check (unit in ('kg', 'm', 'pcs', 'bottles')),   -- needle thread: the unit then in use
  unit_paise  numeric(14, 4) not null check (unit_paise > 0),
  price_paise bigint,                                                        -- the dozen price as typed
  supplier    text check (length(supplier) <= 40),
  bill_no     text check (length(bill_no) <= 20),
  machine_id  text references machines(id),                                  -- bought on the spot for a machine
  at          timestamptz not null,
  entered_at  timestamptz not null,
  by          text not null
);
create index stock_receipts_item on stock_receipts (item_key, at);
-- Issued from the store (a finished oil bottle, the owner's own items). The cost is fixed when issued.
create table stock_issues (
  id          text primary key,
  item_key    text not null references stock_items(key),
  qty         numeric(12, 2) not null check (qty > 0),
  machine_id  text references machines(id),
  cost_paise  bigint not null check (cost_paise >= 0),
  at          timestamptz not null,
  by          text not null
);
-- Thread, bobbin, oil and needle entries the supervisor makes on a machine (tailors' own are in maint_logs).
create table machine_material (
  id          text primary key,
  machine_id  text not null references machines(id),
  kind        text not null check (kind in ('needle', 'thread', 'bobbin', 'oil')),
  amount      numeric(10, 2) not null check (amount > 0),
  unit        text check (unit in ('kg', 'm')),
  at          timestamptz not null,
  by          text not null
);
-- A supervisor's correction of an entry, the tailor's or their own. The original stays; the latest row counts.
create table material_edits (
  id        bigserial primary key,
  entry_id  text not null,
  amount    numeric(10, 2) not null check (amount >= 0),
  was       numeric(10, 2) not null,
  at        timestamptz not null,
  by        text not null
);
create index material_edits_entry on material_edits (entry_id, id desc);
-- Parts fitted to a machine, during a repair (alert_id) or routine maintenance.
create table part_changes (
  id          text primary key,
  machine_id  text not null references machines(id),
  item_key    text not null references stock_items(key),
  qty         integer not null check (qty between 1 and 50),
  cost_paise  bigint not null check (cost_paise >= 0),
  kind        text not null check (kind in ('repair', 'maintenance')),
  alert_id    text references machine_alerts(id),
  note        text check (length(note) <= 200),
  at          timestamptz not null,
  by          text not null
);

-- ---------- Expenses ----------
-- An amount spread evenly over the days it covers. Never deleted: cancelled.
create table expenses (
  id            text primary key,
  type          text not null check (length(type) between 1 and 60),
  amount_paise  bigint not null check (amount_paise between 1 and 100000000),
  from_date     date not null,
  to_date       date not null check (to_date >= from_date),
  note          text check (length(note) <= 80),
  at            timestamptz not null,
  by            text not null,
  cancelled_at  timestamptz,
  cancelled_by  text,
  check ((cancelled_at is null) = (cancelled_by is null))
);

-- ---------- Counting, delivery, damage ----------
-- Pieces counted when they arrive. A recount is a new row; the latest counts.
create table arrival_counts (
  id          bigserial primary key,
  item_id     text not null references job_items(id),
  counted     integer not null check (counted >= 0),
  checked_by  text not null check (length(checked_by) between 1 and 60),
  at          timestamptz not null,
  by          text not null
);
create index arrival_counts_item on arrival_counts (item_id, id desc);
-- Finished and packed, ready to send.
create table ready_batches (
  id          text primary key,
  bill_no     text not null references job_orders(bill_no),
  checked_by  text check (length(checked_by) <= 60),
  at          timestamptz not null,
  by          text not null
);
create table ready_lines (
  batch_id  text not null references ready_batches(id),
  item_id   text not null references job_items(id),
  qty       integer not null check (qty > 0),
  primary key (batch_id, item_id)
);
create table dispatches (
  id           text primary key,
  bill_no      text not null references job_orders(bill_no),
  sent_on      date not null,
  sent_by      text not null references people(id),
  received_by  text not null check (length(received_by) between 1 and 60),
  phone        text not null check (phone ~ '^[6-9][0-9]{9}$'),
  at           timestamptz not null,
  by           text not null
);
create table dispatch_lines (
  dispatch_id  text not null references dispatches(id),
  item_id      text not null references job_items(id),
  qty          integer not null check (qty > 0),
  primary key (dispatch_id, item_id)
);
create table damages (
  id          text primary key,
  bill_no     text not null references job_orders(bill_no),
  item_id     text not null references job_items(id),
  pieces      integer not null check (pieces > 0),
  reason      text not null check (reason in ('cloth', 'stitching', 'cutting', 'other')),
  checked_by  text not null check (length(checked_by) between 1 and 60),
  tailor_id   text references people(id),
  note        text check (length(note) <= 120),
  at          timestamptz not null,
  by          text not null
);
