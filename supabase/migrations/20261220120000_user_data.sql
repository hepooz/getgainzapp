-- Get Gainz: per-user data with row level security.
-- Every table is keyed on user_id = auth.uid() (Supabase Auth, email sign-in).
-- A signed-in user can read and write only their own rows; the anon role gets nothing.

-- Profile, settings and app state: one row per user.
create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  about text,                          -- AppData.profile, the free text the coach reads
  settings jsonb not null default '{}'::jsonb, -- AppData.settings (normalized client-side)
  active_workout_id text,
  data_version int not null default 2,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.routines (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  name text not null,
  subtitle text,
  exercises jsonb not null default '[]'::jsonb, -- PlannedExercise[]
  origin text not null check (origin in ('plan', 'coach', 'custom')),
  position int not null default 0,     -- order on the Train screen
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table public.workouts (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  name text not null,
  routine_id text,
  started_at timestamptz not null,
  finished_at timestamptz,
  source text not null check (source in ('app', 'import')),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- One row per logged set, so progress queries can run in SQL later.
create table public.workout_sets (
  user_id uuid not null default auth.uid(),
  workout_id text not null,
  id text not null,
  exercise text not null,
  set_order int not null,
  weight_kg numeric not null default 0,
  reps numeric,
  seconds numeric,
  rpe numeric check (rpe is null or (rpe >= 0 and rpe <= 10)),
  superset_id text,
  notes text,
  is_warmup boolean not null default false,
  primary key (user_id, workout_id, id),
  foreign key (user_id, workout_id) references public.workouts (user_id, id) on delete cascade
);

create index workouts_user_started_idx on public.workouts (user_id, started_at desc);
create index workout_sets_user_exercise_idx on public.workout_sets (user_id, exercise);

-- Keep updated_at current on every update.
create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
create trigger routines_touch before update on public.routines
  for each row execute function public.touch_updated_at();
create trigger workouts_touch before update on public.workouts
  for each row execute function public.touch_updated_at();

-- Row level security: on for every table, owner-only policies.
alter table public.profiles enable row level security;
alter table public.routines enable row level security;
alter table public.workouts enable row level security;
alter table public.workout_sets enable row level security;

-- (select auth.uid()) is evaluated once per statement instead of once per row.
create policy "own profile: select" on public.profiles for select to authenticated using ((select auth.uid()) = user_id);
create policy "own profile: insert" on public.profiles for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own profile: update" on public.profiles for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own profile: delete" on public.profiles for delete to authenticated using ((select auth.uid()) = user_id);

create policy "own routines: select" on public.routines for select to authenticated using ((select auth.uid()) = user_id);
create policy "own routines: insert" on public.routines for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own routines: update" on public.routines for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own routines: delete" on public.routines for delete to authenticated using ((select auth.uid()) = user_id);

create policy "own workouts: select" on public.workouts for select to authenticated using ((select auth.uid()) = user_id);
create policy "own workouts: insert" on public.workouts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own workouts: update" on public.workouts for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own workouts: delete" on public.workouts for delete to authenticated using ((select auth.uid()) = user_id);

create policy "own sets: select" on public.workout_sets for select to authenticated using ((select auth.uid()) = user_id);
create policy "own sets: insert" on public.workout_sets for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own sets: update" on public.workout_sets for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own sets: delete" on public.workout_sets for delete to authenticated using ((select auth.uid()) = user_id);

-- Signed-out visitors get no access at all, even if a policy is added by mistake later.
revoke all on public.profiles, public.routines, public.workouts, public.workout_sets from anon;
grant select, insert, update, delete on public.profiles, public.routines, public.workouts, public.workout_sets to authenticated;
