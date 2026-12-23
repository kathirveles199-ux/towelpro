-- TOWEL PRO, step 7: the factory's own code for a stock item (23 Dec 2026). Typed by the admin; may be empty.
alter table stock_items add column code text check (length(code) between 1 and 20);
create unique index stock_items_code on stock_items (lower(code));
