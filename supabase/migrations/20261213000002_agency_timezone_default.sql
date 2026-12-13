-- The time zone is no longer asked for. Agencies get a default; it stays in the database
-- because "today" (days left before a cancel date) must be worked out per agency.
alter table policypulse.agencies alter column timezone set default 'America/Chicago';
