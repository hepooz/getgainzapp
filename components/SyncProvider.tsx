"use client";

import { useEffect } from "react";
import { authEnabled, useUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/client";
import { startSync, useSyncStatus } from "@/lib/sync";

/** Syncs the local store with Supabase while someone is signed in. Renders nothing. */
export function SyncProvider() {
  const { user } = useUser();
  const userId = user?.id;
  useEffect(() => {
    if (!authEnabled || !userId) return;
    return startSync(createClient(), userId);
  }, [userId]);
  return null;
}

/** One line saying whether this device's data is backed up. */
export function SyncStatusLine() {
  const s = useSyncStatus();
  const text =
    s.state === "syncing"
      ? "Syncing…"
      : s.state === "synced"
        ? `Synced at ${new Date(s.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}. Your workouts are backed up to your account.`
        : s.state === "offline"
          ? "Offline. Changes are saved here and will sync when you're back online."
          : s.state === "error"
            ? `Sync failed: ${s.message}. It will retry.`
            : "";
  if (!text) return null;
  return <p className={s.state === "error" ? "error small" : "muted small"}>{text}</p>;
}
