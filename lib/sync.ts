"use client";

// Mirrors the local store (lib/store.ts) to Supabase for the signed-in user.
//
// - On sign-in, on returning to the tab, on reconnect and every few minutes it
//   pulls everything, merges it with this device's data (lib/sync-merge.ts) and
//   pushes whatever the server is missing.
// - After each local change it pushes just the difference, a moment later.
// - The app keeps working offline from localStorage; failed pushes retry later.
//
// Row level security in supabase/migrations limits every query to the user's
// own rows, so a bug here can't read or touch anyone else's data.

import { useSyncExternalStore } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getData, initial, replaceData, subscribeData } from "./store";
import { migrate } from "./settings";
import { canon, diffAppData, isEmptyOps, mergeAppData, remoteToAppData } from "./sync-merge";
import { applyOps, fetchRemote } from "./sync-remote";
import { withoutOwnerPlan } from "./sync-seed";
import type { AppData } from "./types";

const PUSH_DELAY_MS = 1500;
const PULL_EVERY_MS = 5 * 60 * 1000;

const baseKey = (userId: string) => `get-gainz:synced:${userId}`;
const OWNER_KEY = "get-gainz:owner";

// ---------- Status, for the UI ----------

export type SyncStatus =
  | { state: "off" }
  | { state: "syncing" }
  | { state: "synced"; at: string }
  | { state: "offline" }
  | { state: "error"; message: string };

let status: SyncStatus = { state: "off" };
const statusListeners = new Set<() => void>();
function setStatus(s: SyncStatus) {
  status = s;
  statusListeners.forEach((l) => l());
}

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    (l) => {
      statusListeners.add(l);
      return () => statusListeners.delete(l);
    },
    () => status,
    () => status,
  );
}

// ---------- What this device last synced ----------

function loadBase(userId: string): AppData | null {
  try {
    const raw = localStorage.getItem(baseKey(userId));
    return raw ? migrate(JSON.parse(raw), initial) : null;
  } catch {
    return null;
  }
}

function saveBase(userId: string, d: AppData) {
  try {
    localStorage.setItem(baseKey(userId), JSON.stringify(d));
  } catch {
    // Storage full: next sync falls back to a first-sync merge, which loses nothing.
    localStorage.removeItem(baseKey(userId));
  }
}

// ---------- The engine ----------

/**
 * Starts syncing for `userId`. Returns a stop function (call it on sign-out).
 * If a different account synced on this device before, its local copy is
 * cleared first (it's safe on the server) so accounts never mix. Data from
 * before sign-in existed only goes into an admin's account.
 */
export function startSync(sb: SupabaseClient, userId: string): () => void {
  let stopped = false;
  let queue: Promise<void> = Promise.resolve();
  let pushTimer: ReturnType<typeof setTimeout> | undefined;
  let applying = false;

  const owner = localStorage.getItem(OWNER_KEY);
  if (owner && owner !== userId) {
    applying = true;
    replaceData(initial());
    applying = false;
  }
  localStorage.setItem(OWNER_KEY, userId);
  // Data here that no account has claimed yet was logged before sign-in existed,
  // which only the owner did. Only an admin's account takes it; anyone else starts clean.
  let unclaimedLocal = !owner;

  // Only the owner (an admin) keeps the "plan" routines; see lib/sync-seed.ts.
  // If the check fails the sync fails before touching anything, and retries later.
  let keepPlan: boolean | null = null;
  const loadKeepPlan = async () => {
    if (keepPlan !== null) return keepPlan;
    const { data, error } = await sb.rpc("is_admin");
    if (error) throw new Error(error.message);
    keepPlan = data === true;
    return keepPlan;
  };

  const run = (job: () => Promise<void>) => {
    queue = queue.then(async () => {
      if (stopped) return;
      setStatus({ state: "syncing" });
      try {
        await job();
        if (!stopped) setStatus({ state: "synced", at: new Date().toISOString() });
      } catch (e) {
        if (stopped) return;
        if (typeof navigator !== "undefined" && !navigator.onLine) setStatus({ state: "offline" });
        else setStatus({ state: "error", message: e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e) });
      }
    });
    return queue;
  };

  /** Pull, merge, push. */
  const pull = () =>
    run(async () => {
      const keep = await loadKeepPlan();
      if (unclaimedLocal && !keep) {
        applying = true;
        replaceData(initial());
        applying = false;
      }
      unclaimedLocal = false;
      const startLocal = getData();
      const remote = remoteToAppData(await fetchRemote(sb));
      const mergedAll = mergeAppData(startLocal, loadBase(userId), remote);
      // Diffing against `remote` turns any stripped routine into a delete on the server.
      const merged = keep ? mergedAll : withoutOwnerPlan(mergedAll);
      const ops = diffAppData(userId, remote, merged);
      if (!isEmptyOps(ops)) await applyOps(sb, userId, ops);
      if (stopped) return;
      saveBase(userId, merged);
      // Keep anything logged while this sync was running.
      const now = getData();
      const next = now === startLocal ? merged : mergeAppData(now, startLocal, merged);
      if (canon(next) !== canon(now)) {
        applying = true;
        replaceData(next);
        applying = false;
      }
      if (next !== merged) schedulePush();
    });

  /** Push only what changed here since the last sync. */
  const push = () =>
    run(async () => {
      const base = loadBase(userId);
      if (!base) {
        void pull(); // queued after this job
        return;
      }
      const local = getData();
      const ops = diffAppData(userId, base, local);
      if (isEmptyOps(ops)) return;
      await applyOps(sb, userId, ops);
      if (!stopped) saveBase(userId, local);
    });

  function schedulePush() {
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => void push(), PUSH_DELAY_MS);
  }

  const unsubscribe = subscribeData(() => {
    if (!applying && !stopped) schedulePush();
  });
  const onVisible = () => {
    if (document.visibilityState === "visible") void pull();
  };
  const onOnline = () => void pull();
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("online", onOnline);
  const interval = setInterval(() => {
    if (document.visibilityState === "visible") void pull();
  }, PULL_EVERY_MS);

  void pull();

  return () => {
    stopped = true;
    clearTimeout(pushTimer);
    clearInterval(interval);
    unsubscribe();
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("online", onOnline);
    setStatus({ state: "off" });
  };
}
