-- Milestone 7: the daily engine.
-- A reminder is now tied to the cancel date it was written for, so changing a cancel date lets the
-- new date's reminder days go out (the old log rows stay). Other emails stay once per notice.
alter table policypulse.notifications add column if not exists cancel_date date;
update policypulse.notifications n set cancel_date = (select cancel_date from policypulse.notices x where x.id = n.notice_id) where cancel_date is null;

drop index if exists policypulse.notifications_no_duplicates;
create unique index if not exists notifications_no_dup_reminder
  on policypulse.notifications (notice_id, coalesce(days_left, 0), coalesce(cancel_date, date '1970-01-01')) where kind = 'reminder';
create unique index if not exists notifications_no_dup_other
  on policypulse.notifications (notice_id, kind) where kind <> 'reminder';
