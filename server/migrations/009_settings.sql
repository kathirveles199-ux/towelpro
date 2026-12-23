-- TOWEL PRO, step 9: what Settings needs to save from the screens: factory-wide values such as the
-- number of floor columns (an empty column has no machine to remember it by).
create table factory_settings (
  key         text primary key check (length(key) <= 40),
  value       jsonb not null,
  updated_at  timestamptz not null default now(),
  updated_by  text not null
);
