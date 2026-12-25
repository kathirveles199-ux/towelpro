-- TOWEL PRO, step 11: a tailor's thread, bobbin, oil or needle entry keeps the machine it was made on.
-- Until now it was worked out from the machine the tailor has today, so giving that machine to someone
-- else moved the entry, or lost it from stock and costs.
alter table maint_logs add column machine_id text references machines(id);
-- Needle changes: the alert sent with them holds the machine.
update maint_logs m set machine_id = a.machine_id
  from hour_slots s, machine_alerts a
 where s.id = m.slot_id and a.tailor_shift_id = s.tailor_shift_id and m.kind = 'needle' and a.kind = 'needle' and a.at = m.at;
