-- TOWEL PRO, step 1: people, sign-in, settings, audit (backend plan, 22 Dec 2026).
-- Rules (see the backend plan's data model):
--   facts are added, not overwritten; money is whole paise; every row says who and when;
--   kinds and statuses are short codes the app translates; business IDs (T07, M04) are the keys.
-- This file creates tables only. It holds no data, no passwords and no PINs.

-- ---------- Settings and lists ----------

create table company (
  id          boolean primary key default true check (id),   -- exactly one row
  name        text not null check (length(name) between 1 and 80),
  gstin       text check (gstin ~ '^[0-9]{2}[A-Z0-9]{13}$'),
  address     text check (length(address) <= 300),
  updated_at  timestamptz not null default now(),
  updated_by  text not null
);

create table shifts (
  id          text primary key check (id ~ '^[A-Z][A-Z0-9]{0,7}$'),   -- 'D' = Day
  name        text not null check (length(name) between 1 and 20),
  created_at  timestamptz not null default now(),
  created_by  text not null,
  removed_at  timestamptz,
  removed_by  text
);

-- A shift's clock hours from a date. A change is a new row valid from the next day,
-- so a shift already running is never cut short. A shift may cross midnight (end < start).
create table shift_timings (
  shift_id    text not null references shifts(id),
  valid_from  date not null,
  start_hour  smallint not null check (start_hour between 0 and 23),
  end_hour    smallint not null check (end_hour between 0 and 23),
  created_at  timestamptz not null default now(),
  created_by  text not null,
  primary key (shift_id, valid_from),
  check ((end_hour - start_hour + 24) % 24 between 4 and 14)
);

create table machines (
  id          text primary key check (id ~ '^M[0-9]{2,3}$'),
  col         smallint not null check (col between 0 and 5),     -- floor column, from the left
  position    smallint not null check (position >= 0),          -- place in the column, from the top
  added_at    timestamptz not null default now(),
  added_by    text not null,
  retired_at  timestamptz,
  retired_by  text
);

create table pick_lists (
  id          bigserial primary key,
  list        text not null check (list in ('towelTypes', 'sizes', 'colours', 'companies', 'parts')),
  value       text not null check (length(value) between 1 and 60),
  added_at    timestamptz not null default now(),
  added_by    text not null,
  removed_at  timestamptz,
  removed_by  text
);
create unique index pick_lists_one_live_value on pick_lists (list, lower(value)) where removed_at is null;

-- ---------- People and access ----------

create table people (
  id                    text primary key check (id ~ '^[ASTH][0-9]{2,3}$'),
  name                  text not null check (length(name) between 1 and 60),
  role                  text not null check (role in ('admin', 'supervisor', 'tailor', 'helper')),
  designation           text check (length(designation) <= 40),
  phone                 text check (phone ~ '^[6-9][0-9]{9}$'),
  joined_on             date,
  shift_id              text references shifts(id),
  home_machine          text references machines(id),
  daily_wage_paise      integer check (daily_wage_paise between 0 and 500000),        -- helpers (up to Rs 5,000)
  monthly_salary_paise  integer check (monthly_salary_paise between 0 and 20000000),  -- supervisors (up to Rs 2,00,000)
  active                boolean not null default true,
  created_at            timestamptz not null default now(),
  created_by            text not null,
  check (substr(id, 1, 1) = case role when 'admin' then 'A' when 'supervisor' then 'S' when 'tailor' then 'T' else 'H' end),
  check (role = 'helper' or daily_wage_paise is null),
  check (role = 'supervisor' or monthly_salary_paise is null),
  check (role = 'tailor' or home_machine is null)
);

-- A person's PIN, scrambled (scrypt). Nobody can read a PIN back.
create table credentials (
  person_id   text primary key references people(id),
  pin_hash    text not null check (pin_hash like 'scrypt$%'),
  set_at      timestamptz not null default now(),
  set_by      text not null
);

-- Wrong PINs and wrong recovery codes, counted per typed ID ('T07', 'A01:code'), even for IDs that do not exist,
-- and per phone address ('ip:192.168.1.23'), so nobody can try one PIN against every ID.
create table signin_tries (
  key           text primary key check (length(key) <= 60),
  count         smallint not null default 0,
  locked_until  timestamptz,
  updated_at    timestamptz not null default now()
);

create table sessions (
  id            uuid primary key default gen_random_uuid(),
  token_hash    text not null unique,                    -- SHA-256 of the cookie token; the token itself is never stored
  person_id     text not null references people(id),
  mode          text not null check (mode in ('admin', 'supervisor', 'tailor')),
  device        text check (length(device) <= 120),
  ip            inet,
  started_at    timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  ended_at      timestamptz,
  ended_by      text,
  end_reason    text check (end_reason in ('signedOut', 'idle', 'endedByAdmin', 'pinReset'))
);
create index sessions_live on sessions (person_id) where ended_at is null;

-- "Forgot PIN": a request to the admin, who decides.
create table pin_requests (
  id          bigserial primary key,
  person_id   text not null references people(id),
  asked_at    timestamptz not null default now(),
  decision    text check (decision in ('reset', 'notNow')),
  decided_at  timestamptz,
  decided_by  text,
  check ((decision is null) = (decided_at is null))
);
create unique index pin_requests_one_open on pin_requests (person_id) where decision is null;

-- The admin's one-time recovery code (printed once, kept in the office safe), scrambled.
create table admin_recovery (
  id           bigserial primary key,
  admin_id     text not null references people(id),
  code_hash    text not null check (code_hash like 'scrypt$%'),
  made_at      timestamptz not null default now(),
  made_by      text not null,
  used_at      timestamptz,
  replaced_at  timestamptz
);
create unique index admin_recovery_one_ready on admin_recovery (admin_id) where used_at is null and replaced_at is null;

-- ---------- Record-keeping ----------

-- Every change anyone made. Written by the server only; the app's database user may add rows, never change them.
create table audit_log (
  id          bigserial primary key,
  at          timestamptz not null default now(),
  person_id   text,
  session_id  uuid,
  action      text not null check (length(action) <= 40),
  entity      text check (length(entity) <= 40),
  entity_id   text check (length(entity_id) <= 60),
  before      jsonb,
  after       jsonb
);
create index audit_log_entity on audit_log (entity, entity_id);

-- A save the server has already handled: a retry from weak Wi-Fi gets the first answer, not a second save.
create table request_ids (
  id          uuid primary key,
  person_id   text not null,
  at          timestamptz not null default now(),
  status      smallint not null,
  response    jsonb not null
);

-- ---------- Defaults (app settings, not client data) ----------
-- The Day shift, 9 am to 6 pm (client, 21 Dec 2026: only the Day shift by default; work after 6 pm is overtime).
insert into shifts (id, name, created_by) values ('D', 'Day', 'system');
insert into shift_timings (shift_id, valid_from, start_hour, end_hour, created_by) values ('D', '2026-01-01', 9, 18, 'system');
