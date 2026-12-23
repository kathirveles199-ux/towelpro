-- TOWEL PRO, step 8: a queued order can be cancelled and restored (the record is kept, BR-13).
alter table order_events drop constraint order_events_event_check;
alter table order_events add constraint order_events_event_check check (event in ('makeActive', 'moveBack', 'finishStitching', 'cancel', 'restore'));
alter table order_events add column reason text check (length(reason) <= 120);
