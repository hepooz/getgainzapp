-- Get Gainz: who uses the coach, and a daily limit per person.
--
-- The coach API (app/api/coach) calls coach_start() before each message and
-- coach_finish() after it, as the signed-in user. Message text is never stored.
-- Days run midnight to midnight UTC.

-- ---------- Tables ----------

-- One row only. Change the limit on the app's admin page, or with:
--   update public.coach_settings set daily_limit = 20;
create table public.coach_settings (
  id boolean primary key default true check (id),
  daily_limit int not null default 10 check (daily_limit between 0 and 1000) -- messages per person per day
);
insert into public.coach_settings default values;

-- One row per message sent to the coach.
create table public.coach_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  finished_at timestamptz,             -- null if the server never reported back
  outcome text check (outcome in ('ok', 'error', 'stopped')),
  model text,                          -- the model that answered
  requests int not null default 0 check (requests >= 0), -- calls to the AI provider, including retries
  prompt_tokens int not null default 0 check (prompt_tokens >= 0),
  completion_tokens int not null default 0 check (completion_tokens >= 0)
);
create index coach_usage_user_created_idx on public.coach_usage (user_id, created_at desc);
create index coach_usage_created_idx on public.coach_usage (created_at);

-- ---------- Called by the coach API ----------

/**
 * Counts one message against the signed-in user's limit for today. usage_id is null
 * if they have none left. Failed messages count too: they still reach the AI provider,
 * and a refund here could be called by anyone to get around the limit.
 */
create function public.coach_start(out usage_id bigint, out daily_limit int)
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_used int;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  -- One at a time per person, so two messages sent together can't both take the last one.
  perform pg_advisory_xact_lock(hashtextextended('coach:' || v_user::text, 0));

  select s.daily_limit into coach_start.daily_limit from public.coach_settings s;
  select count(*) into v_used from public.coach_usage u
   where u.user_id = v_user and u.created_at >= date_trunc('day', now(), 'UTC');

  if v_used < coach_start.daily_limit then
    insert into public.coach_usage (user_id) values (v_user) returning id into usage_id;
  end if;
end;
$$;

/** Fills in what a message used. Works once, and only on the caller's own message. */
create function public.coach_finish(
  usage_id bigint, outcome text, model text, requests int, prompt_tokens int, completion_tokens int
) returns void
language sql security definer set search_path = '' as $$
  update public.coach_usage u
     set finished_at = now(),
         outcome = coach_finish.outcome,
         model = left(coach_finish.model, 200),
         requests = coach_finish.requests,
         prompt_tokens = coach_finish.prompt_tokens,
         completion_tokens = coach_finish.completion_tokens
   where u.id = coach_finish.usage_id
     and u.user_id = (select auth.uid())
     and u.finished_at is null;
$$;

-- ---------- Called by the admin page ----------

/** Coach use per person: today, and over the last 30 days. Returns nothing to non-admins. */
create function public.coach_usage_summary() returns table (
  user_id uuid, email text, messages_today bigint, messages bigint, requests_today bigint, tokens bigint, last_used timestamptz
)
language sql stable security definer set search_path = '' as $$
  select u.user_id,
         a.email::text,
         count(*) filter (where u.created_at >= date_trunc('day', now(), 'UTC')),
         count(*),
         coalesce(sum(u.requests) filter (where u.created_at >= date_trunc('day', now(), 'UTC')), 0),
         sum(u.prompt_tokens::bigint + u.completion_tokens),
         max(u.created_at)
    from public.coach_usage u
    join auth.users a on a.id = u.user_id
   where (select public.is_admin())
     and u.created_at >= now() - interval '30 days'
   group by u.user_id, a.email
   order by 4 desc;
$$;

-- ---------- Access ----------

alter table public.coach_settings enable row level security;
alter table public.coach_usage enable row level security;

create policy "coach settings: admin select" on public.coach_settings for select to authenticated using ((select public.is_admin()));
create policy "coach settings: admin update" on public.coach_settings for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- coach_usage has no policies: it is only reachable through the functions above.
revoke all on public.coach_settings, public.coach_usage from anon, authenticated;
grant select, update (daily_limit) on public.coach_settings to authenticated;

revoke execute on function public.coach_start(), public.coach_finish(bigint, text, text, int, int, int), public.coach_usage_summary()
  from public, anon;
grant execute on function public.coach_start(), public.coach_finish(bigint, text, text, int, int, int), public.coach_usage_summary()
  to authenticated;
