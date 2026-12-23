-- TOWEL PRO, step 6: the latest overtime time the admin allows per shift (23 Dec 2026). No row = no limit.
create table overtime_limits (
  shift_id    text not null references shifts(id),
  valid_from  date not null,
  latest_hour smallint check (latest_hour between 0 and 23),   -- null: limit removed
  created_at  timestamptz not null default now(),
  created_by  text not null,
  primary key (shift_id, valid_from)
);
