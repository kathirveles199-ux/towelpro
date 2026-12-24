-- What the running server may do (role towelpro_app). Run by install.ps1 and after every update by
-- update.ps1, as the database owner. The app cannot create, alter or drop tables, and can delete rows
-- only where the code does.
revoke create on schema public from public;
grant usage on schema public to towelpro_app;
grant select, insert, update on all tables in schema public to towelpro_app;
grant usage, select on all sequences in schema public to towelpro_app;
grant delete on item_rates, item_prices, job_items, signin_tries, piece_lines to towelpro_app;
-- The audit log is added to, never changed.
revoke update on audit_log from towelpro_app;
revoke insert, update on schema_migrations from towelpro_app;
