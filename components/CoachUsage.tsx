"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Row = {
  user_id: string;
  email: string | null;
  messages_today: number;
  messages: number;
  requests_today: number;
  tokens: number;
  last_used: string;
};

const compact = new Intl.NumberFormat("en-GB", { notation: "compact", maximumFractionDigits: 1 });

/** Admin only: who has used the coach, and the daily limit per person. */
export function CoachUsage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [limit, setLimit] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const sb = createClient();
    const [usage, settings] = await Promise.all([
      sb.rpc("coach_usage_summary"),
      sb.from("coach_settings").select("daily_limit").single<{ daily_limit: number }>(),
    ]);
    const failed = usage.error ?? settings.error;
    if (failed) return setError(failed.message);
    setRows(usage.data as Row[]);
    setLimit(settings.data!.daily_limit);
    setDraft(String(settings.data!.daily_limit));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const value = Number(draft);
  const valid = draft.trim() !== "" && Number.isInteger(value) && value >= 0 && value <= 1000;

  const save = async () => {
    setBusy(true);
    setError("");
    const { error } = await createClient().from("coach_settings").update({ daily_limit: value }).eq("id", true);
    setBusy(false);
    if (error) return setError(error.message);
    setLimit(value);
  };

  if (error && limit === null) return <p className="error small">Couldn&apos;t load coach use: {error}</p>;
  if (rows === null || limit === null) return <p className="muted">Loading…</p>;

  const requestsToday = rows.reduce((n, r) => n + r.requests_today, 0);
  return (
    <>
      <section className="card stack">
        <form
          className="row between"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label className="small muted">
            Messages per person per day{" "}
            <input type="number" min={0} max={1000} value={draft} onChange={(e) => setDraft(e.target.value)} style={{ width: 80 }} />
          </label>
          <button className="small" type="submit" disabled={busy || !valid || value === limit}>
            {busy ? "Saving…" : "Save"}
          </button>
        </form>
        <p className="muted small">
          {limit === 0 ? "The coach is off for everyone. " : ""}
          {requestsToday} AI request{requestsToday === 1 ? "" : "s"} today across everyone. Days start at midnight UTC.
        </p>
        {error && <p className="error small">{error}</p>}
      </section>
      {rows.length === 0 ? (
        <p className="muted small">Nobody has used the coach in the last 30 days.</p>
      ) : (
        rows.map((r) => (
          <section key={r.user_id} className="card stack">
            <div className="row between">
              <h3 style={{ overflowWrap: "anywhere" }}>{r.email ?? "No email"}</h3>
              <span className={`pill${r.messages_today >= limit ? " accent" : ""}`}>
                {r.messages_today} of {limit} today
              </span>
            </div>
            <p className="muted small">
              Last 30 days: {r.messages} message{r.messages === 1 ? "" : "s"}, {compact.format(r.tokens)} tokens. Last used{" "}
              {new Date(r.last_used).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}.
            </p>
          </section>
        ))
      )}
    </>
  );
}
