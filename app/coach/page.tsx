"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { actions, useAppData } from "@/lib/store";
import { askCoach, toApiMessages, type ChatTurn } from "@/lib/coach-client";
import { historyText, insightsText, routinesText, usedExerciseNames } from "@/lib/coach-context";
import type { ProposedPriorities, ProposedRoutine } from "@/lib/coach-schema";
import { newId } from "@/lib/id";
import { RoutineBlocks, target } from "@/components/RoutineBlocks";
import type { Routine } from "@/lib/types";

interface Turn extends ChatTurn {
  proposal?: ProposedRoutine | null;
  proposalError?: string;
  savedIds?: string[];
  /** Set when the saved proposal updated the routine the user brought from the builder. */
  updatedName?: string;
  /** A propose_priorities offer, and whether the user applied it. */
  priorities?: ProposedPriorities | null;
  prioritiesApplied?: boolean;
}

const CHAT_KEY = "get-gainz:coach-chat";

/** What to tell the coach happened to a card it showed. */
function toolResult(name: unknown, turn: Turn): string {
  if (name === "propose_priorities") {
    return turn.prioritiesApplied
      ? "Shown to the user, who applied the new priority muscles."
      : "Shown to the user as a confirm card. Not applied yet.";
  }
  return turn.savedIds?.length ? "Shown to the user, who saved it to their routines." : "Shown to the user as cards. Not saved yet.";
}

function ProposalCard({ turn, onSave, updates }: { turn: Turn; onSave: () => void; updates?: string }) {
  const [open, setOpen] = useState(false);
  const p = turn.proposal!;
  return (
    <div className="card stack" style={{ alignSelf: "stretch" }}>
      <div>
        <strong>Proposed plan</strong>
        <p className="muted small">{p.summary}</p>
      </div>
      {p.routines.map((r, i) => (
        <div key={i}>
          <h3>
            {r.name}
            {r.subtitle ? <span className="muted"> · {r.subtitle}</span> : null}
          </h3>
          {!open && (
            <p className="muted small">
              {r.exercises
                .map((e) => `${e.name} ${target({ ...e, id: "", superset: e.superset ?? undefined, notes: e.notes ?? undefined })}`)
                .join(" · ")}
            </p>
          )}
          {open && (
            <RoutineBlocks
              exercises={r.exercises.map((e, j) => ({
                ...e,
                id: String(j),
                superset: e.superset ?? undefined,
                notes: e.notes ?? undefined,
              }))}
            />
          )}
        </div>
      ))}
      <div className="row">
        {turn.savedIds?.length ? (
          turn.updatedName ? (
            <span className="muted">Updated {turn.updatedName}. <Link href={`/routines/${turn.savedIds[0]}`}>See routine</Link></span>
          ) : (
            <span className="muted">Saved. <Link href="/">See routines</Link></span>
          )
        ) : (
          <button className="primary" onClick={onSave}>
            {updates && p.routines.length === 1
              ? `Update ${updates}`
              : `Save ${p.routines.length === 1 ? "routine" : `${p.routines.length} routines`}`}
          </button>
        )}
        <button className="ghost" onClick={() => setOpen(!open)}>
          {open ? "Less" : "Details"}
        </button>
      </div>
    </div>
  );
}

function PrioritiesCard({ turn, current, onApply }: { turn: Turn; current: string[]; onApply: () => void }) {
  const p = turn.priorities!;
  const same = p.muscles.length === current.length && p.muscles.every((m) => current.includes(m));
  return (
    <div className="card stack" style={{ alignSelf: "stretch" }}>
      <div>
        <strong>Update priority muscles?</strong>
        {p.reason && <p className="muted small">{p.reason}</p>}
      </div>
      <div className="chips" style={{ marginTop: 0 }}>
        {p.muscles.length ? p.muscles.map((m) => <span className="pill accent" key={m}>{m}</span>) : <span className="pill">No priorities</span>}
      </div>
      <p className="muted small">Now: {current.length ? current.join(", ") : "none"}</p>
      <div className="row">
        {turn.prioritiesApplied || same ? (
          <span className="muted">
            Applied. <Link href="/settings">See goals</Link>
          </span>
        ) : (
          <button className="primary" onClick={onApply}>
            Apply
          </button>
        )}
      </div>
    </div>
  );
}

export default function CoachPage() {
  const data = useAppData();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showProfile, setShowProfile] = useState(false);
  const [profileDraft, setProfileDraft] = useState<string | null>(null);
  /** A routine from the builder that the coach is helping finish; a one-routine proposal updates it in place. */
  const [replaceId, setReplaceId] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(CHAT_KEY);
      if (saved) setTurns(JSON.parse(saved));
    } catch {}
    // Arriving from the routine builder: prefill the ask so the user can add to it before sending.
    const params = new URLSearchParams(window.location.search);
    const ask = params.get("ask");
    if (ask) {
      setInput(ask);
      setReplaceId(params.get("replace"));
      window.history.replaceState(null, "", "/coach");
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, []);
  useEffect(() => {
    if (!busy) localStorage.setItem(CHAT_KEY, JSON.stringify(turns));
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns, busy]);

  if (!data) return null;
  const profile = profileDraft ?? data.profile ?? "";
  const replacing = replaceId ? data.routines.find((r) => r.id === replaceId) : undefined;

  async function send(text: string) {
    if (!data || !text.trim() || busy) return;
    setError(null);
    const next: Turn[] = [...turns, { role: "user", text: text.trim() }];
    setTurns([...next, { role: "assistant", text: "" }]);
    setInput("");
    setBusy(true);
    try {
      const reply = await askCoach(
        {
          messages: toApiMessages(next, toolResult),
          context: {
            profile: data.profile,
            routines: routinesText(data),
            history: historyText(data),
            insights: insightsText(data),
            exerciseNames: usedExerciseNames(data),
          },
        },
        (text) => setTurns([...next, { role: "assistant", text }]),
      );
      setTurns([
        ...next,
        {
          role: "assistant",
          text: reply.text,
          content: reply.content,
          proposal: reply.proposal,
          proposalError: reply.proposalError,
          priorities: reply.priorities ?? null,
        },
      ]);
    } catch (e) {
      setTurns(turns);
      setInput(text);
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  function save(index: number) {
    const t = turns[index];
    if (!t.proposal) return;
    const toExercises = (id: string, r: ProposedRoutine["routines"][number]) =>
      r.exercises.map((e, j) => ({
        ...e,
        id: `${id}-${j}-${Date.now().toString(36)}`,
        superset: e.superset ?? undefined,
        notes: e.notes ?? undefined,
      }));
    if (replacing && t.proposal.routines.length === 1) {
      const r = t.proposal.routines[0];
      actions.saveRoutine({ ...replacing, subtitle: replacing.subtitle ?? r.subtitle ?? undefined, exercises: toExercises(replacing.id, r) });
      setTurns(turns.map((x, i) => (i === index ? { ...x, savedIds: [replacing.id], updatedName: replacing.name } : x)));
      setReplaceId(null);
      return;
    }
    const ids: string[] = [];
    for (const r of t.proposal.routines) {
      const id = newId("r");
      ids.push(id);
      const routine: Routine = {
        id,
        name: r.name,
        subtitle: r.subtitle ?? undefined,
        origin: "coach",
        createdAt: new Date().toISOString(),
        exercises: toExercises(id, r),
      };
      actions.saveRoutine(routine);
    }
    setTurns(turns.map((x, i) => (i === index ? { ...x, savedIds: ids } : x)));
  }

  return (
    <div style={{ paddingBottom: 80 }}>
      <div className="row between">
        <h1>Coach</h1>
        <div className="row">
          <button className="ghost small" onClick={() => setShowProfile(!showProfile)}>
            About me
          </button>
          {turns.length > 0 && (
            <button className="ghost small" onClick={() => setTurns([])} disabled={busy}>
              New chat
            </button>
          )}
        </div>
      </div>

      {showProfile && (
        <div className="card stack" style={{ marginBottom: 12 }}>
          <p className="muted small">
            The coach reads this, along with your routines and recent lifts. Goals, height and weight, equipment, injuries,
            how you like sessions laid out.
          </p>
          <textarea rows={8} value={profile} onChange={(e) => setProfileDraft(e.target.value)} />
          <div className="row">
            <button
              className="primary"
              onClick={() => {
                actions.saveProfile(profile);
                setProfileDraft(null);
                setShowProfile(false);
              }}
            >
              Save
            </button>
          </div>
        </div>
      )}

      <div className="chat">
        {turns.length === 0 && (
          <div className="card stack">
            <p>Tell me what you're working towards and I'll build routines around it.</p>
            <div className="row wrap">
              {[
                "Build me a plan for bigger shoulders and arms",
                "I only have 45 minutes, 3 days a week",
                "My curls have stalled. What should I change?",
              ].map((s) => (
                <button key={s} className="small" onClick={() => send(s)}>
                  {s}
                </button>
              ))}
            </div>
            {!data.profile && (
              <p className="muted small">
                Tip: fill in <button className="ghost small" style={{ minHeight: 0, padding: 0 }} onClick={() => setShowProfile(true)}>About me</button> so
                the coach knows your goals and equipment.
              </p>
            )}
          </div>
        )}
        {turns.map((t, i) => (
          <div key={i} style={{ display: "contents" }}>
            {(t.text || (busy && i === turns.length - 1)) && (
              <div className={`bubble ${t.role}`}>{t.text || <span className="muted">Thinking…</span>}</div>
            )}
            {t.proposal && <ProposalCard turn={t} onSave={() => save(i)} updates={replacing?.name} />}
            {t.proposalError && <p className="error small">{t.proposalError}</p>}
            {t.priorities && (
              <PrioritiesCard
                turn={t}
                current={data.settings.priorityMuscles}
                onApply={() => {
                  actions.setPriorities(t.priorities!.muscles);
                  setTurns(turns.map((x, j) => (j === i ? { ...x, prioritiesApplied: true } : x)));
                }}
              />
            )}
          </div>
        ))}
        {error && <p className="error">{error}</p>}
        <div ref={bottom} />
      </div>

      <div className="composer">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
        >
          <input
            ref={inputRef}
            placeholder="Message the coach"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={busy}
            aria-label="Message"
          />
          <button className="primary" type="submit" disabled={busy || !input.trim()}>
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
