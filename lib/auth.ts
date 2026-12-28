"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "./supabase/client";
import { authEnabled } from "./supabase/env";
import { safeNext } from "./safe-next";

export { authEnabled };

/** The signed-in Supabase user, or null. `loading` is true until the first check finishes. */
export function useUser(): { user: User | null; loading: boolean } {
  const [state, setState] = useState<{ user: User | null; loading: boolean }>({ user: null, loading: authEnabled });

  useEffect(() => {
    if (!authEnabled) return;
    const supabase = createClient();
    let live = true;
    supabase.auth.getUser().then(({ data }) => {
      if (live) setState({ user: data.user ?? null, loading: false });
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (live) setState({ user: session?.user ?? null, loading: false });
    });
    return () => {
      live = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return state;
}

/** Turns Supabase's sign-in errors into something a person can act on. */
export function friendlyAuthError(e: unknown, fallback: string, withInvite = false): string {
  const msg = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? "");
  // Without a code, the database refuses to create the account unless the email is pre-approved.
  if (/signups? not allowed|user not found/i.test(msg) || (!withInvite && /database error saving new user|invite_/i.test(msg))) {
    return "There's no account for that email yet. Choose Create account and enter your invite code.";
  }
  if (/database error saving new user|invite_/i.test(msg)) {
    return "That invite code isn't valid. It may have been used up, expired or been cancelled.";
  }
  if (/rate limit|too many/i.test(msg)) return "Too many emails were sent. Wait a few minutes and try again.";
  return msg || fallback;
}

/**
 * Emails a sign-in link (and a one-time code, if the Supabase email template includes it).
 * Without `inviteCode` it works for existing accounts and pre-approved emails; with one
 * it creates the account. Either way the database refuses a new account unless the
 * email is pre-approved or the code is valid (supabase/migrations, auth.users trigger).
 */
export async function sendEmailSignIn(email: string, next = "/", inviteCode?: string) {
  const supabase = createClient();
  const emailRedirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext(next))}`;
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim(),
    options: inviteCode ? { emailRedirectTo, data: { invite_code: inviteCode.trim() } } : { emailRedirectTo },
  });
  if (error) throw new Error(friendlyAuthError(error, "Couldn't send the email.", Boolean(inviteCode)));
}

/** Whether an invite code can still be used. The database checks again at sign-up. */
export async function checkInviteCode(code: string): Promise<boolean> {
  const { data, error } = await createClient().rpc("check_invite_code", { code: code.trim() });
  if (error) throw new Error("Couldn't check the invite code. Try again.");
  return data === true;
}

/** Signs in with the code from the email, for when the link would open in another browser. */
export async function verifyEmailCode(email: string, code: string) {
  const { error } = await createClient().auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "email" });
  if (error) throw error;
}

/** Signs out and goes to the sign-in page, since nothing else is visible signed out. */
export async function signOut() {
  await createClient().auth.signOut();
  window.location.assign("/login");
}

/**
 * Whether the signed-in user is an admin: null while checking. The database
 * enforces admin-only access; this only decides what to show.
 */
export function useIsAdmin(): boolean | null {
  const { user, loading } = useUser();
  const [admin, setAdmin] = useState<boolean | null>(null);
  const userId = user?.id;
  useEffect(() => {
    if (loading) return;
    if (!authEnabled || !userId) {
      setAdmin(false);
      return;
    }
    let live = true;
    createClient()
      .rpc("is_admin")
      .then(({ data }) => {
        if (live) setAdmin(data === true);
      });
    return () => {
      live = false;
    };
  }, [userId, loading]);
  return admin;
}
