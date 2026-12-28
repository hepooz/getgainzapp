-- Workouts that came from a CSV file are labelled 'import'. Relabels existing rows.
-- Safe to run more than once.
begin;
alter table public.workouts drop constraint if exists workouts_source_check;
update public.workouts set source = 'import' where source not in ('app', 'import');
alter table public.workouts add constraint workouts_source_check check (source in ('app', 'import'));
commit;
