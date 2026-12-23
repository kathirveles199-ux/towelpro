-- TOWEL PRO, step 3: the tailor's day: shifts worked, hour slots, pieces, pauses, maintenance, alerts (23 Dec 2026).
-- Creates tables only. It holds no data.

create table tailor_shifts (
  id                text primary key,
  tailor_id         text not null references people(id),
  work_date         date not null,                       -- the date the shift started
  shift_id          text not null references shifts(id),
  start_hour        smallint not null,
  end_hour          smallint not null,
  shift_start       timestamptz not null,
  shift_end         timestamptz not null,
  ot_end            timestamptz not null,
  started_at        timestamptz not null,
  end_requested_at  timestamptz,
  ended_at          timestamptz,
  ending            boolean not null default false,
  after_hours       boolean not null default false,
  closed_at         timestamptz                          -- "Close day": it leaves the tailor's screen, the record stays
);
create unique index tailor_shifts_one_open on tailor_shifts (tailor_id) where closed_at is null;

create table hour_slots (
  id               text primary key,
  tailor_shift_id  text not null references tailor_shifts(id),
  starts_at        timestamptz not null,
  ends_at          timestamptz not null,
  closed_at        timestamptz,
  overtime         boolean not null default false,
  partial          boolean not null default false,
  status           text not null check (status in ('running', 'due', 'submitted')),
  submitted_at     timestamptz
);
create unique index hour_slots_one_running on hour_slots (tailor_shift_id) where status = 'running';

-- Pieces entered. The rate is the one in force when saved (BR-02) and never changes.
create table piece_lines (
  id           text primary key,
  slot_id      text not null references hour_slots(id),
  line_no      smallint not null,
  bill_no      text not null references job_orders(bill_no),
  item_id      text not null references job_items(id),
  stitch       text not null check (stitch in ('1/4', '1/2', '3/4')),
  colour       text not null,
  qty          integer not null check (qty between 0 and 2000),
  rate_paise   integer not null check (rate_paise between 1 and 1000),
  approved     integer check (approved >= 0),
  returned     integer check (returned >= 0),
  approved_at  timestamptz,
  approved_by  text,
  unique (slot_id, line_no),
  check ((approved is null) = (returned is null)),
  check (approved is null or approved + returned = qty)
);

create table work_pauses (
  tailor_shift_id  text not null references tailor_shifts(id),
  since            timestamptz not null,
  until            timestamptz,
  reason           text not null check (reason in ('break', 'repair')),
  primary key (tailor_shift_id, since)
);

create table maint_logs (
  id       text primary key,
  slot_id  text not null references hour_slots(id),
  kind     text not null check (kind in ('needle', 'thread', 'bobbin', 'oil')),
  amount   numeric(10, 2) not null check (amount > 0),
  unit     text check (unit in ('kg', 'm')),
  at       timestamptz not null
);

create table machine_alerts (
  id               text primary key,
  tailor_id        text not null references people(id),
  tailor_shift_id  text not null references tailor_shifts(id),
  slot_id          text references hour_slots(id),
  machine_id       text references machines(id),
  kind             text not null check (kind in ('repair', 'needle')),
  at               timestamptz not null,
  status           text not null check (status in ('open', 'closed')),
  closed_at        timestamptz
);
