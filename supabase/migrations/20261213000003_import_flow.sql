-- Import flow (Milestone 3): the uploaded rows are kept on the batch until the admin confirms or discards.
-- The rows are removed (set to null) when the batch is saved, discarded or goes stale.
alter table policypulse.import_batches add column if not exists payload jsonb;
alter table policypulse.import_batches add column if not exists mapping jsonb;
alter table policypulse.import_batches add column if not exists result jsonb;
alter table policypulse.import_batches drop constraint if exists import_batches_status_check;
alter table policypulse.import_batches add constraint import_batches_status_check
  check (status in ('uploaded', 'checked', 'saved', 'discarded'));
alter table policypulse.import_batches alter column status set default 'uploaded';
