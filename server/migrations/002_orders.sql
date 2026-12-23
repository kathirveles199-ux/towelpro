-- TOWEL PRO, step 2: job orders, items, tailor rates, customer prices, order events, assignments (23 Dec 2026).
-- Facts are added, not overwritten: a changed rate or price is a new row, and the latest row counts.
-- Creates tables only. It holds no data.

create table job_orders (
  bill_no      text primary key check (bill_no ~ '^[A-Za-z0-9/-]{1,20}$'),
  company      text not null check (length(company) between 1 and 80),
  gstin        text check (length(gstin) = 15),
  received_on  date not null,
  received_at  text check (length(received_at) <= 8),
  received_by  text not null check (length(received_by) between 1 and 60),
  deadline     date not null check (deadline >= received_on),
  created_at   timestamptz not null default now(),
  created_by   text not null
);
create unique index job_orders_bill_any_case on job_orders (lower(bill_no));

create table job_items (
  id          text primary key,
  bill_no     text not null references job_orders(bill_no),
  line_no     smallint not null check (line_no >= 1),
  name        text not null check (length(name) between 1 and 60),
  towel_type  text not null check (length(towel_type) between 1 and 60),
  dimensions  text not null check (length(dimensions) between 1 and 40),
  colours     text[] not null check (cardinality(colours) >= 1),
  quantity    integer not null check (quantity between 1 and 1000000),
  sides       text not null check (sides in ('4', '2')),
  design      text check (length(design) <= 40),
  unique (bill_no, line_no)
);

-- What the tailor is paid for a piece. 'all' is not used yet: it is there so that a later
-- "one rate per item" choice (a separate enhancement) needs no change to existing data.
create table item_rates (
  id          bigserial primary key,
  item_id     text not null references job_items(id),
  stitch      text not null check (stitch in ('1/4', '1/2', '3/4', 'all')),
  rate_paise  integer not null check (rate_paise between 1 and 1000),
  set_at      timestamptz not null default now(),
  set_by      text not null
);
create index item_rates_latest on item_rates (item_id, stitch, id desc);

-- What the customer pays for a piece, without GST. Only the admin ever receives it.
-- price_paise null = the price was removed.
create table item_prices (
  id           bigserial primary key,
  item_id      text not null references job_items(id),
  stitch       text not null check (stitch in ('1/4', '1/2', '3/4', 'all')),
  price_paise  integer check (price_paise between 1 and 500000),
  set_at       timestamptz not null default now(),
  set_by       text not null
);
create index item_prices_latest on item_prices (item_id, stitch, id desc);

-- What happened to an order; its state today is these in order.
create table order_events (
  id       bigserial primary key,
  bill_no  text not null references job_orders(bill_no),
  event    text not null check (event in ('makeActive', 'moveBack', 'finishStitching')),
  at       timestamptz not null default now(),
  by       text not null
);
create index order_events_bill on order_events (bill_no, id);

create table assignments (
  id         bigserial primary key,
  tailor_id  text not null references people(id),
  bill_no    text not null references job_orders(bill_no),
  at         timestamptz not null default now(),
  by         text not null
);
create index assignments_tailor on assignments (tailor_id, id desc);
