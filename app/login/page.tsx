"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { authEnabled, checkInviteCode, sendEmailSignIn, signOut, useIsAdmin, useUser, verifyEmailCode } from "@/lib/auth";
import { safeNext } from "@/lib/safe-next";
import { Icon } from "@/components/Icon";
import { SyncStatusLine } from "@/components/SyncProvider";

function Account() {
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const { user, loading } = useUser();
  const isAdmin = useIsAdmin();
  const [mode, setMode] = useState<"signin" | "create">(params.get("invite") ? "create" : "signin");
  const [invite, setInvite] = useState(params.get("invite") ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(params.get("error") ? "That sign-in link didn't work. It may have expired; send a new one." : "");
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");

  if (!authEnabled) {
    return (
      <section className="card stack">
        <h3>Sign-in isn&apos;t set up</h3>
        <p className="muted small">
          Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to turn on email sign-in. Until then the app
          is open to anyone and your data stays in this browser.
        </p>
      </section>
    );
  }

  if (loading) return <p className="muted">Checking…</p>;

  if (user) {
    const name = (user.user_metadata?.full_name as string | undefined) ?? user.email ?? "Signed in";
    return (
      <section className="card stack">
        <div>
          <h3>{name}</h3>
          {user.email && name !== user.email && <p className="muted small">{user.email}</p>}
          <p className="muted small">Signed in with email.</p>
          <SyncStatusLine />
        </div>
        <Link href={next} className="button primary block">
          Continue
        </Link>
        {isAdmin && (
          <Link href="/admin" className="button block">
            Admin
          </Link>
        )}
        <button
          className="block"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await signOut();
            setBusy(false);
          }}
        >
          Sign out
        </button>
      </section>
    );
  }

  const run = async (fn: () => Promise<void>, fallback: string) => {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : fallback);
    } finally {
      setBusy(false);
    }
  };

  if (sentTo) {
    return (
      <section className="card stack">
        <div>
          <h3>Check your email</h3>
          <p className="muted small">
            We sent a sign-in link to <strong>{sentTo}</strong>. Open it on this device, or type the code from the email
            here.
          </p>
        </div>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await verifyEmailCode(sentTo, code);
              window.location.assign(next);
            }, "That code didn't work.");
          }}
        >
          <input
            className="code-input"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="123456"
            maxLength={10}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            aria-label="Code from the email"
          />
          <button className="primary block" disabled={busy || code.length < 6}>
            {busy ? "Checking…" : "Sign in"}
          </button>
        </form>
        {error && <p className="error small">{error}</p>}
        <div className="row between">
          <button className="ghost small" disabled={busy} onClick={() => run(() => sendEmailSignIn(sentTo, next, mode === "create" ? invite : undefined), "Couldn't send the email.")}>
            Send again
          </button>
          <button
            className="ghost small"
            onClick={() => {
              setSentTo("");
              setCode("");
              setError("");
            }}
          >
            Use another email
          </button>
        </div>
      </section>
    );
  }

  const creating = mode === "create";
  return (
    <section className="card stack">
      <div className="segmented" role="group" aria-label="Sign in or create an account">
        <button type="button" aria-pressed={!creating} onClick={() => { setMode("signin"); setError(""); }}>
          Sign in
        </button>
        <button type="button" aria-pressed={creating} onClick={() => { setMode("create"); setError(""); }}>
          Create account
        </button>
      </div>
      <p className="muted small">
        {creating
          ? "Get Gainz is invite-only. Enter the invite code you were given and your email, and we'll send you a link to finish."
          : "Enter your email and we'll send you a sign-in link. No password needed."}
      </p>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const to = email.trim();
          run(async () => {
            if (creating && !(await checkInviteCode(invite))) {
              throw new Error("That invite code isn't valid. It may have been used up, expired or been cancelled.");
            }
            await sendEmailSignIn(to, next, creating ? invite : undefined);
            setSentTo(to);
          }, "Couldn't send the email.");
        }}
      >
        {creating && (
          <input
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            required
            placeholder="Invite code"
            value={invite}
            onChange={(e) => setInvite(e.target.value)}
            aria-label="Invite code"
          />
        )}
        <input
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-label="Email"
        />
        <button className="primary block" disabled={busy || !email.includes("@") || (creating && invite.trim().length < 6)}>
          {busy ? "Sending…" : creating ? "Create my account" : "Email me a sign-in link"}
        </button>
      </form>
      {error && <p className="error small">{error}</p>}
    </section>
  );
}

function Header() {
  const { user } = useUser();
  return (
    <>
      {(user || !authEnabled) && (
        <Link href="/" className="back">
          <Icon name="back" size={18} /> Train
        </Link>
      )}
      <h1>{user || !authEnabled ? "Account" : "Get Gainz"}</h1>
    </>
  );
}

export default function LoginPage() {
  return (
    <div className="stack">
      <Header />
      <Suspense fallback={<p className="muted">Checking…</p>}>
        <Account />
      </Suspense>
    </div>
  );
}
