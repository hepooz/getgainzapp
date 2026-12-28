-- Get Gainz: invite-only sign-up and admins.
--
-- A new account can only be created with a valid invite code, or for an email an
-- admin has pre-approved. This is enforced by a trigger on auth.users, so it holds
-- however the sign-up request is made, not just in the app's UI.
--
-- The app sends the code as user metadata: signInWithOtp({ email, options: { data: { invite_code } } }).
-- Accounts that already exist are not affected.

-- ---------- Tables ----------

-- Who is an admin. Nobody can write this table through the API; add admins with
-- SQL or through public.preapproved_emails.make_admin.
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Emails allowed to sign up without a code (for bootstrapping the first admin).
create table public.preapproved_emails (
  email text primary key check (email = lower(email)),
  make_admin boolean not null default false,
  created_at timestamptz not null default now()
);

-- Codes are stored normalized: upper case, letters and digits only.
create table public.invite_codes (
  code text primary key default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))
    check (code ~ '^[A-Z0-9]{6,32}$'),
  note text,                                   -- who it's for, shown on the admin page
  max_uses int not null default 1 check (max_uses > 0),
  used_count int not null default 0 check (used_count >= 0),
  expires_at timestamptz,
  revoked_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.invite_redemptions (
  code text not null references public.invite_codes (code) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  email text,
  redeemed_at timestamptz not null default now(),
  primary key (code, user_id)
);

-- ---------- Helpers ----------

create function public.normalize_invite_code(raw text) returns text
language sql immutable set search_path = '' as $$
  select upper(regexp_replace(coalesce(raw, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

/** True if the signed-in user is an admin. */
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;

/**
 * Lets the sign-up form say "that code isn't valid" before it sends an email.
 * Returns only true/false. The real check happens in the auth.users trigger.
 */
create function public.check_invite_code(code text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.invite_codes c
    where c.code = public.normalize_invite_code(check_invite_code.code)
      and c.revoked_at is null
      and (c.expires_at is null or c.expires_at > now())
      and c.used_count < c.max_uses
  );
$$;

-- ---------- The gate ----------

create function public.enforce_invite_on_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(coalesce(new.email, ''));
  v_code text := public.normalize_invite_code(new.raw_user_meta_data ->> 'invite_code');
  v_ok boolean;
begin
  -- Never keep the code on the user.
  new.raw_user_meta_data := coalesce(new.raw_user_meta_data, '{}'::jsonb) - 'invite_code';

  if v_email <> '' and exists (select 1 from public.preapproved_emails where email = v_email) then
    return new;
  end if;

  if v_code = '' then
    raise exception 'invite_required: an invite code is needed to create an account'
      using errcode = 'P0001';
  end if;

  update public.invite_codes c
     set used_count = c.used_count + 1
   where c.code = v_code
     and c.revoked_at is null
     and (c.expires_at is null or c.expires_at > now())
     and c.used_count < c.max_uses
  returning true into v_ok;

  if not coalesce(v_ok, false) then
    raise exception 'invite_invalid: that invite code is not valid' using errcode = 'P0001';
  end if;

  -- Remembered for the after-insert trigger, which records the redemption.
  new.raw_app_meta_data := coalesce(new.raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('invite_code', v_code);
  return new;
end;
$$;

create function public.after_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_code text := new.raw_app_meta_data ->> 'invite_code';
begin
  if v_code is not null then
    insert into public.invite_redemptions (code, user_id, email) values (v_code, new.id, new.email)
    on conflict do nothing;
  end if;
  if exists (select 1 from public.preapproved_emails where email = lower(new.email) and make_admin) then
    insert into public.admins (user_id) values (new.id) on conflict do nothing;
  end if;
  return new;
end;
$$;

create trigger enforce_invite_on_signup before insert on auth.users
  for each row execute function public.enforce_invite_on_signup();
create trigger after_signup after insert on auth.users
  for each row execute function public.after_signup();

-- ---------- Access ----------

alter table public.admins enable row level security;
alter table public.preapproved_emails enable row level security;
alter table public.invite_codes enable row level security;
alter table public.invite_redemptions enable row level security;

-- Signed-in users can see whether they themselves are an admin; nobody can change it.
create policy "admins: see own row" on public.admins for select to authenticated
  using ((select auth.uid()) = user_id);

-- Admins manage invite codes and can see who used them.
create policy "invites: admin select" on public.invite_codes for select to authenticated using ((select public.is_admin()));
create policy "invites: admin insert" on public.invite_codes for insert to authenticated
  with check ((select public.is_admin()) and used_count = 0 and created_by = (select auth.uid()));
create policy "invites: admin update" on public.invite_codes for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "redemptions: admin select" on public.invite_redemptions for select to authenticated using ((select public.is_admin()));

revoke all on public.admins, public.preapproved_emails, public.invite_codes, public.invite_redemptions from anon, authenticated;
grant select on public.admins to authenticated;
grant select, insert on public.invite_codes to authenticated;
grant update (note, max_uses, expires_at, revoked_at) on public.invite_codes to authenticated;
grant select on public.invite_redemptions to authenticated;

revoke execute on function public.enforce_invite_on_signup(), public.after_signup() from public, anon, authenticated;
revoke execute on function public.check_invite_code(text), public.is_admin() from public;
grant execute on function public.check_invite_code(text) to anon, authenticated;
grant execute on function public.is_admin() to authenticated;
-- Supabase Auth inserts into auth.users as supabase_auth_admin; the trigger functions are
-- security definer, so they run as their owner and need nothing else.
grant execute on function public.enforce_invite_on_signup(), public.after_signup() to supabase_auth_admin;
