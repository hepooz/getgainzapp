# Get Gainz

> **This is a hobby project.** One person is building it to learn and for their own training.
>
> - **You're welcome to copy it.** Fork it, change it, run your own. The [MIT licence](LICENSE) allows nearly anything, as long as you keep the licence text with it.
> - **It's at your own risk.** It comes as is, with no support and no promise that it works, is secure or will be kept up.
> - **It doesn't take contributions.** Please don't send pull requests, issues or feature requests. If you want something different, change your own copy.
> - **It isn't medical or fitness advice.** The suggestions and the AI coach can be wrong. You decide what is safe for you to lift.

A phone-friendly workout app built around a home gym:

- **Routines** grouped by station (rack and cables first, then bench and dumbbells), with supersets kept inside one station. New accounts start with no routines.
- **Workout logging**: a set table per exercise (set, previous, kg, reps or seconds, RPE). Last time's numbers show as grey suggestions, so one tap on the check logs a set as suggested. Tapping RPE opens a keypad with the efforts from 6 to 10, each explained as reps left. Logging a set starts a 90-second rest timer you can nudge by 15 seconds or skip, and the workout clock runs at the top.
- **Progress**: import a workout CSV, chart estimated 1-rep max (or best reps for bodyweight lifts) per exercise, and export everything back to CSV in the same layout.
- **Coach**: chat about your goals and get a full plan back as routine cards you can save. It reads your "About me" notes, current routines and recent lifts. Runs on a free model through OpenRouter (Meta Muse Ember 1.1 by default), or on Claude (`claude-opus-5-5`) if you prefer.
- **Plate calculator**: barbell exercises have a Plates button. It shows what to put on each side for a target weight, or the closest you can load without going over, and fills in the next set. The sliders button sets your bar weight and which plates you have; both sync with your other settings.
- **Coach during a workout**: the spark icon on each exercise opens one-tap changes (swap for something similar, skip, do earlier or later, remove from the routine) and a chat about it. The one in the top bar asks about the whole workout. Changes are for today unless you also apply them to your routine. One-tap changes don't use the AI; chat messages count towards the daily limit. Today's changed list is kept on the device, while routine changes sync as usual.

## Run it locally

```bash
npm install
cp .env.example .env.local   # then add your OPENROUTER_API_KEY
npm run dev                  # http://localhost:3000
```

Open it on your phone over the same network, or deploy it (below). The coach needs an API key; everything else works without it.

## Choosing the coach's model

The server picks the model from whichever key is set:

| Set | Coach runs on | Cost |
| --- | --- | --- |
| `OPENROUTER_API_KEY` | Free models on [OpenRouter](https://openrouter.ai): `z-ai/glm-5.3:free`, then `nvidia/nemotron-3-ultra-550b-a55b:free`, then the `openrouter/free` router. `OPENROUTER_MODEL`, if set, is tried first | Free |
| `ANTHROPIC_API_KEY` only | Claude `claude-opus-5-5` | Paid per message |

If both are set, OpenRouter wins. To switch back to Claude, delete `OPENROUTER_API_KEY` and redeploy.

Free OpenRouter models allow 20 messages a minute and 50 a day (1,000 a day once you've bought $10 of credits at any point). A message that comes back with a malformed plan uses one extra request to ask the model to fix it. Free models can change or be withdrawn, so the coach moves to the next model in the list when one is gone, down or overloaded. Only free models are in the list, so a fallback never costs money. To prefer a different one, set `OPENROUTER_MODEL` to a free model from [openrouter.ai/models](https://openrouter.ai/models?max_price=0).

Smaller models are looser with the plan format, so the server tidies common slips (numbers as text, "8-12" in one field, missing fields, a plan written as JSON in the message) before checking it, and asks once for a corrected plan if it still doesn't fit.

## Deploy

It's a standard Next.js app, so Vercel works out of the box: import the repo, set `OPENROUTER_API_KEY` (or `ANTHROPIC_API_KEY`). Only signed-in users can use the coach (`/api/coach` checks the Supabase session), so strangers can't use up your key.

## Email sign-in (optional)

Once sign-in is set up, the whole app is behind it: signed-out visitors only see the sign-in page, and API routes answer 401. New accounts need an invite code (see [Invite codes and admins](#invite-codes-and-admins)).

Sign-in uses [Supabase Auth](https://supabase.com/docs/guides/auth/auth-email-passwordless) with email: you type your email, get a link (or a 6-digit code), and you're in. No passwords and no Google or other third-party account. It's off until the two Supabase variables are set; without them the app is open, works as before and no sign-in button shows. Once signed in, your data syncs to your account (see [Where data lives](#where-data-lives)).

One-time setup:

1. **Keys.** In your Supabase project, copy the Project URL and the anon (publishable) key from Project Settings > API into `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (locally in `.env.local`, and in Vercel's environment variables, then redeploy).
2. **Allowed return addresses.** In Supabase, Authentication > URL Configuration: set Site URL to your production address, and add `http://localhost:3000/**` plus your own Vercel address (for example `https://your-app.vercel.app/**`) under Redirect URLs. A link pointing anywhere else falls back to the Site URL.
3. **Optional: show a code in the email.** The default email only has a link. On a phone the link can open in a different browser from the app, so it's handy to also get a code. In Authentication > Emails > Magic Link, add a line such as `Or enter this code: {{ .Token }}` to the template. Do the same in the Confirm signup template, which is what a brand-new account gets.

Email is on by default in Supabase. Its built-in sender only allows a few emails an hour, which is fine for a handful of people; for more, add a custom SMTP sender (Resend, Postmark and others have free tiers) under Authentication > Emails > SMTP Settings.

How it fits together: the Train screen's person icon opens `/login`. The emailed link goes through Supabase to `/auth/callback`, which swaps its one-time code for a session cookie; typing the code signs you in on the spot. `proxy.ts` keeps the cookie fresh. Code that needs the user imports `useUser()` from `lib/auth.ts` in the browser, or `createClient()` from `lib/supabase/server.ts` on the server.

## Smart training layer

Everything runs in the browser from logged sets; nothing needs an account or the server.

- **Next-session suggestions.** The logger prefills each exercise with a suggested weight and reps and a one-line reason ("Hit 10s at RPE 8 → +2.5 kg"). The rule is double progression with an RPE limit (`suggestNext` in `lib/insights.ts`). Missing the target by one or two reps repeats the weight; missing it by three or more suggests a lighter weight that should make the target reachable. Overwrite the numbers any time.
- **Warm-ups.** Tap a set number to mark it as a warm-up (W). Warm-ups are left out of every calculation, and export to CSV as "Warmup".
- **e1RM with RPE.** Weight ÷ %1RM for reps plus reps in reserve; Epley when there's no RPE.
- **Plateaus and regressions.** No new best in 3 sessions and 3+ weeks (4+ sessions needed); a regression is more than 5% under the best. The Progress chart rings new bests and shades the plateau.
- **Weekly volume.** Hard sets per muscle (RPE 7+ or no RPE; secondary muscles count half) against targets from the priority muscles you pick: 14–22 for priorities, 6–10 for the rest, 10–16 each if none. Muscles per exercise are in `lib/muscles.ts`.
- **Insights** on the Train screen show the worst three flags. Volume flags use the last full week.
- **Training goals** (the sliders icon on Train) hold priorities, custom ranges, target RPE and the smallest weight jumps. The coach can also offer new priorities; it shows a confirm card and never changes them on its own.

## Where data lives

Everything is saved in the browser's localStorage first, so the app works offline and without an account. Use **Export CSV** on the Progress page as a backup.

When you're signed in, `lib/sync.ts` also keeps a copy in Supabase Postgres, so your routines, workouts, sets, settings and "About me" notes follow you to any device. Coach chats stay on the device.

- **Tables** (`supabase/migrations/`): `profiles` (settings, About me, active workout), `routines`, `workouts` and `workout_sets` (one row per set).
- **Row level security** is on for every table. Each row carries `user_id`, which defaults to `auth.uid()`, and every policy only allows `auth.uid() = user_id`, so a signed-in user can only read and change their own rows. Signed-out visitors (the `anon` role) have no access at all.
- **How syncing works.** On sign-in, when you come back to the tab, when you reconnect and every 5 minutes, the app pulls your data, merges it with this device's copy, and pushes what the server is missing. After each change it pushes just that change a moment later. Changes made on this device since the last sync win; anything else (edits or deletes from another device) comes from the server. The first time a device syncs, the server's version wins where both have the same item, and anything only this device has is added, so nothing logged offline is lost.
- **New accounts start empty.** The owner's Mon/Wed/Fri plan (routines with origin `plan`, from `lib/seed.ts`) only stays in admin accounts: sync strips it from anyone else's, on the device and on the server. Data a device holds from before sign-in existed (no account has synced there yet) only goes into an admin's account; anyone else signing in there starts clean.
- **Switching accounts** on one device clears the local copy before the new account's data loads; the previous account's data is safe on the server.
- The account page shows when the last sync finished, or why it failed.

One-time setup, after the email sign-in steps above: in Supabase open **SQL Editor**, paste the contents of `supabase/migrations/20261220120000_user_data.sql` and run it (or run `supabase db push` if you use the Supabase CLI). No new environment variables are needed. Databases set up before 28 December 2026 also need `supabase/migrations/20261228120000_import_source.sql`, run before deploying the matching code; otherwise newly imported workouts won't sync.

## Invite codes and admins

Sign-up is invite-only. The sign-in page has two tabs: **Sign in** works for existing accounts (and pre-approved emails), and **Create account** asks for an invite code. The rule lives in the database, not just the page: a trigger on `auth.users` (`supabase/migrations/20261220140000_invites_and_admins.sql`) refuses to create any account unless the email is pre-approved or the sign-up carries a valid code, and it uses the code up in the same step.

- **Admins** are listed in `public.admins`, which nobody can change through the API. An admin's account page has an **Admin** button that opens `/admin`, where they can make codes (with a note, a number of uses and an expiry), copy an invite link (`/login?invite=CODE`, which fills the code in), cancel codes and see who used them.
- **The first admin.** After running the migration, pre-approve your own email in the SQL Editor, then sign in with it. The account is created and made an admin on that first sign-in, without a code:

  ```sql
  insert into public.preapproved_emails (email, make_admin) values ('you@example.com', true);
  ```

  To make an existing account an admin: `insert into public.admins (user_id) select id from auth.users where email = 'them@example.com';`
- **Existing data.** Workouts logged before sign-in live in that browser. The first time you sign in there, they upload into your account (see [Where data lives](#where-data-lives)).

One-time setup: run `supabase/migrations/20261220140000_invites_and_admins.sql` in the SQL Editor after the user-data migration. Keep "Allow new users to sign up" on in Authentication > Sign In / Providers; the trigger does the gatekeeping.

## Coach use and daily limit

Everyone shares the server's one AI key, so each person gets a set number of coach messages a day: 10 by default, admins included. The day starts at midnight UTC. Every message sent counts, even if the coach then fails, because it may still use up the shared allowance.

Admins see who has used the coach on `/admin` (messages today and over the last 30 days, tokens, last used) and change the limit there. Setting it to 0 switches the coach off for everyone. `public.coach_usage` holds one row per message with the person, time, model, tokens and whether it worked. It never holds what was said.

One-time setup: run `supabase/migrations/20261222230000_coach_usage.sql` in the SQL Editor after the invites migration. Until then the coach still works, but with no record and no limit.

## Checks

```bash
npm test          # CSV import/export, progress maths, coach plan parsing
npm run typecheck
npm run build
```
