-- TOWEL PRO, step 4: the supervisor's floor: repair and needle fixes, machine changes (23 Dec 2026).
-- Adds to the tables only. It holds no data.

alter table machine_alerts
  add column left_machine   boolean not null default false,   -- the tailor moved to another machine; the alert stays
  add column fixed_by       text,
  add column service_paise  integer check (service_paise between 0 and 10000000),
  add column note           text check (length(note) <= 200);

-- A machine change is a swap: two tailors exchange machines.
create table machine_moves (
  id        bigserial primary key,
  at        timestamptz not null,
  by        text not null,
  tailor_a  text not null references people(id),
  from_a    text not null references machines(id),
  to_a      text not null references machines(id),
  tailor_b  text not null references people(id),
  from_b    text not null references machines(id),
  to_b      text not null references machines(id)
);
create index machine_moves_at on machine_moves (at);
