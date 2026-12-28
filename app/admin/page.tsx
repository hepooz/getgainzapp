"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { authEnabled, useIsAdmin, useUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/client";
import { formatInviteCode } from "@/lib/invite-format";
import { CoachUsage } from "@/components/CoachUsage";
import { Icon } from "@/components/Icon";

type Invite = {
  code: string;
  note: string | null;
  max_uses: number;
  used_count: number;
  expires_at: string | null;
  revoked_at: string | null;
  created_at: string;
  invite_redemptions: { email: string | null; redeemed_at: string }[];
};

function inviteState(i: Invite): string {
  if (i.revoked_at) return "Cancelled";
  if (i.expires_at && new Date(i.expires_at) <= new Date()) return "Expired";
  if (i.used_count >= i.max_uses) return "Used up";
  return i.max_uses > 1 ? `${i.used_count} of ${i.max_uses} used` : "Unused";
}

function Invites() {
  const [invites, setInvites] = useState<Invite[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [uses, setUses] = useState(1);
  const [days, setDays] = useState(14);
  const [copied, setCopied] = useState("");

  const load = useCallback(async () => {
    const { data, error } = await createClient()
      .from("invite_codes")
      .select("code, note, max_uses, used_count, expires_at, revoked_at, created_at, invite_redemptions(email, redeemed_at)")
      .order("created_at", { ascending: false });
    if (error) setError(error.message);
    else setInvites(data as Invite[]);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async () => {
    setBusy(true);
    setError("");
    const { error } = await createClient()
      .from("invite_codes")
      .insert({
        note: note.trim() || null,
        max_uses: uses,
        expires_at: days > 0 ? new Date(Date.now() + days * 86_400_000).toISOString() : null,
      });
    setBusy(false);
    if (error) return setError(error.message);
    setNote("");
    await load();
  };

  const revoke = async (code: string) => {
    const { error } = await createClient().from("invite_codes").update({ revoked_at: new Date().toISOString() }).eq("code", code);
    if (error) setError(error.message);
    await load();
  };

  const copyLink = async (code: string) => {
    const link = `${window.location.origin}/login?invite=${formatInviteCode(code)}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(code);
      setTimeout(() => setCopied(""), 2000);
    } catch {
      setError(`Couldn't copy. The link is ${link}`);
    }
  };

  return (
    <>
      <section className="card stack">
        <h3>New invite code</h3>
        <input placeholder="Who it's for (optional)" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Who it's for" />
        <div className="row between">
          <label className="small muted">
            Uses{" "}
            <input type="number" min={1} max={100} value={uses} onChange={(e) => setUses(Math.max(1, Number(e.target.value) || 1))} style={{ width: 70 }} />
          </label>
          <label className="small muted">
            Expires in{" "}
            <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
              <option value={1}>1 day</option>
              <option value={7}>7 days</option>
              <option value={14}>14 days</option>
              <option value={30}>30 days</option>
              <option value={0}>Never</option>
            </select>
          </label>
        </div>
        <button className="primary block" disabled={busy} onClick={create}>
          {busy ? "Creating…" : "Create code"}
        </button>
        {error && <p className="error small">{error}</p>}
      </section>

      {invites === null ? (
        <p className="muted">Loading…</p>
      ) : invites.length === 0 ? (
        <p className="muted small">No invite codes yet.</p>
      ) : (
        invites.map((i) => {
          const state = inviteState(i);
          const usable = !i.revoked_at && i.used_count < i.max_uses && !(i.expires_at && new Date(i.expires_at) <= new Date());
          return (
            <section key={i.code} className="card stack">
              <div className="row between">
                <h3 style={{ fontFamily: "ui-monospace, monospace", letterSpacing: ".05em" }}>{formatInviteCode(i.code)}</h3>
                <span className="pill">{state}</span>
              </div>
              {i.note && <p className="small">{i.note}</p>}
              <p className="muted small">
                Made {new Date(i.created_at).toLocaleDateString()}
                {i.expires_at && !i.revoked_at ? `, expires ${new Date(i.expires_at).toLocaleDateString()}` : ""}
              </p>
              {i.invite_redemptions.length > 0 && (
                <p className="muted small">Used by {i.invite_redemptions.map((r) => r.email ?? "someone").join(", ")}</p>
              )}
              {usable && (
                <div className="row between">
                  <button className="small" onClick={() => copyLink(i.code)}>
                    {copied === i.code ? "Copied" : "Copy invite link"}
                  </button>
                  <button className="ghost small" onClick={() => revoke(i.code)}>
                    Cancel code
                  </button>
                </div>
              )}
            </section>
          );
        })
      )}
    </>
  );
}

export default function AdminPage() {
  const { loading } = useUser();
  const isAdmin = useIsAdmin();
  return (
    <div className="stack">
      <Link href="/login" className="back">
        <Icon name="back" size={18} /> Account
      </Link>
      <h1>Admin</h1>
      {!authEnabled ? (
        <p className="muted">Sign-in isn&apos;t set up.</p>
      ) : loading || isAdmin === null ? (
        <p className="muted">Checking…</p>
      ) : isAdmin ? (
        <>
          <h2>Coach use</h2>
          <CoachUsage />
          <h2>Invite codes</h2>
          <Invites />
        </>
      ) : (
        <p className="muted">Only admins can see this page.</p>
      )}
    </div>
  );
}
