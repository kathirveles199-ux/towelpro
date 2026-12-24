-- TOWEL PRO, step 10: oil top-ups are recorded in millilitres (owner, 24 Dec 2026). Entries made before this
-- have no unit: they stay as the number of top-ups, since how much oil each one took was never recorded.
alter table maint_logs drop constraint maint_logs_unit_check;
alter table maint_logs add constraint maint_logs_unit_check check (unit in ('kg', 'm', 'ml'));
alter table machine_material drop constraint machine_material_unit_check;
alter table machine_material add constraint machine_material_unit_check check (unit in ('kg', 'm', 'ml'));
