"use client";

import { useEffect, useRef, useState } from "react";
import { askCoach, toApiMessages, type ChatTurn } from "@/lib/coach-client";
import { historyText, insightsText, usedExerciseNames, workoutText } from "@/lib/coach-context";
import type { ProposedChanges, WorkoutChange } from "@/lib/coach-schema";
import { knownExerciseNames } from "@/lib/exercises";
import { actions } from "@/lib/store";
import type { AppData, PlannedExercise, Routine, Workout } from "@/lib/types";
import { change, changeRoutine, changeToday, describeChange, rackFirst, sameExercises, similarExercises } from "@/lib/workout-plan";
import { ExerciseRow } from "./ExercisePicker";
import { Sheet } from "./ExerciseSheet";
import { Icon } from "./Icon";
import { shortName } from "./RoutineBlocks";

type Scope = "today" | "routine";

interface Turn extends ChatTurn {
  /** The exercise a question was asked about. */
  about?: string;
  changes?: ProposedChanges | null;
  proposalError?: string;
  /** Set once the user has made the suggested changes. */
  applied?: Scope;
}

// One chat per workout, on this device only, like the Coach tab's.
const CHAT_KEY = "get-gainz:workout-chat";

function toolResult(_tool: unknown, turn: Turn): string {
  if (turn.applied === "today") return "Shown to the user, who made the change for today only.";
  if (turn.applied === "routine") return "Shown to the user, who made the change today and in their saved routine.";
  return "Shown to the user as a card. Not made yet.";
}

interface Props {
  data: AppData;
  workout: Workout;
  /** The saved routine this workout follows, if it still exists. */
  routine?: Routine;
  today: PlannedExercise[];
  /** The exercise the coach was opened from; null when opened for the whole workout. */
  about: string | null;
  onChangeToday: (list: PlannedExercise[]) => void;
  onClose: () => void;
}

/** The coach during a workout: one-tap changes to an exercise, and a chat that can suggest them. */
export function WorkoutCoach({ data, workout, routine, today, about, onChangeToday, onClose }: Props) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [swapping, setSwapping] = useState(false);
  /** The last one-tap change, so it can be undone or carried over to the routine. */
  const [quick, setQuick] = useState<{ changes: WorkoutChange[]; scope: Scope } | null>(null);
  /** Puts things back as they were before the last change; `turn` is the chat card it came from, if any. */
  const [undo, setUndo] = useState<{ turn: number | null; run: () => void } | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const open = useRef(true);

  useEffect(() => {
    open.current = true;
    try {
      const saved = JSON.parse(localStorage.getItem(CHAT_KEY) ?? "null");
      if (saved?.workoutId === workout.id) setTurns(saved.turns);
    } catch {}
    setLoaded(true);
    return () => {
      open.current = false;
    };
  }, [workout.id]);
  useEffect(() => {
    if (loaded && !busy) localStorage.setItem(CHAT_KEY, JSON.stringify({ workoutId: workout.id, turns }));
  }, [turns, busy, loaded, workout.id]);

  const scrollDown = () => setTimeout(() => bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" }), 50);

  /** What a change would do. `routine` is null when the saved routine would stay the same. */
  function preview(changes: WorkoutChange[]) {
    const nextToday = changeToday(today, changes, workout);
    const nextRoutine = routine ? changeRoutine(routine.exercises, changes, nextToday) : [];
    return {
      today: sameExercises(today, nextToday) ? null : nextToday,
      routine: routine && !sameExercises(rackFirst(routine.exercises), nextRoutine) ? nextRoutine : null,
    };
  }

  function apply(changes: WorkoutChange[], scope: Scope, turn: number | null) {
    const next = preview(changes);
    const before = { today, routine };
    if (next.today) onChangeToday(next.today);
    if (scope === "routine" && routine && next.routine) actions.saveRoutine({ ...routine, exercises: next.routine });
    setUndo({
      turn,
      run: () => {
        if (next.today) onChangeToday(before.today);
        if (scope === "routine" && before.routine) actions.saveRoutine(before.routine);
      },
    });
    if (turn === null) setQuick({ changes, scope });
    else setTurns(turns.map((t, i) => (i === turn ? { ...t, applied: scope } : t)));
  }

  function undoLast() {
    if (!undo) return;
    undo.run();
    if (undo.turn === null) setQuick(null);
    else setTurns(turns.map((t, i) => (i === undo.turn ? { ...t, applied: undefined } : t)));
    setUndo(null);
  }

  async function send(text: string) {
    if (!text.trim() || busy) return;
    setError(null);
    const next: Turn[] = [...turns, { role: "user", text: text.trim(), about: about ?? undefined }];
    setTurns([...next, { role: "assistant", text: "" }]);
    setInput("");
    setBusy(true);
    scrollDown();
    try {
      const reply = await askCoach(
        {
          messages: toApiMessages(
            next.map((t) => (t.about ? { ...t, text: `(About ${t.about}) ${t.text}` } : t)),
            toolResult,
          ),
          context: {
            workout: { text: workoutText(data, workout, today), exercises: today.map((e) => e.name) },
            profile: data.profile,
            history: historyText(data),
            insights: insightsText(data),
            exerciseNames: usedExerciseNames(data),
          },
        },
        (soFar) => setTurns([...next, { role: "assistant", text: soFar }]),
      );
      const done: Turn[] = [
        ...next,
        { role: "assistant", text: reply.text, content: reply.content, changes: reply.changes, proposalError: reply.proposalError },
      ];
      setTurns(done);
      // Closed while waiting: keep the reply for when it's opened again.
      if (!open.current) localStorage.setItem(CHAT_KEY, JSON.stringify({ workoutId: workout.id, turns: done }));
      scrollDown();
    } catch (e) {
      setTurns(turns);
      setInput(text);
      setError(e instanceof Error ? e.message : "Something went wrong.");
      scrollDown();
    } finally {
      setBusy(false);
    }
  }

  const at = today.findIndex((e) => e.name === about);
  const here = at >= 0 ? today[at] : null;
  const inRoutine = Boolean(routine?.exercises.some((e) => e.name === about));
  const hasSets = workout.sets.some((s) => s.exercise === about);
  const similar =
    swapping && about
      ? similarExercises(about, {
          names: knownExerciseNames(usedExerciseNames(data)),
          exclude: today.map((e) => e.name),
          logged: new Set(data.workouts.flatMap((w) => w.sets.map((s) => s.exercise))),
          settings: data.settings,
        })
      : [];
  const quickNext = quick && preview(quick.changes);

  return (
    <Sheet title="Coach" onClose={onClose}>
      <h2 className="sheet-title">{about ? shortName(about) : "Ask the coach"}</h2>

      {quick ? (
        <div className="card stack coach-done">
          <div>
            <strong>{quick.changes.map(describeChange).join(". ")}</strong>
            <p className="muted small">{quick.scope === "routine" ? "Done today and in your routine." : "Done for today. Your routine is unchanged."}</p>
          </div>
          <div className="row wrap">
            {quick.scope === "today" && quickNext?.routine && routine && (
              <button
                className="small primary"
                onClick={() => {
                  const before = undo;
                  actions.saveRoutine({ ...routine, exercises: quickNext.routine! });
                  setQuick({ ...quick, scope: "routine" });
                  setUndo({
                    turn: null,
                    run: () => {
                      before?.run();
                      actions.saveRoutine(routine);
                    },
                  });
                }}
              >
                Change my routine too
              </button>
            )}
            {undo?.turn === null && (
              <button className="small" onClick={undoLast}>
                Undo
              </button>
            )}
            <button className="small ghost" onClick={onClose}>
              Back to workout
            </button>
          </div>
        </div>
      ) : (
        here &&
        (swapping ? (
          <div>
            <button className="ghost small back-btn" onClick={() => setSwapping(false)}>
              <Icon name="back" size={16} /> Back
            </button>
            <p className="muted small">These work the same main muscles. Tap one to do it today instead.</p>
            <div className="ex-list">
              {similar.map((n) => (
                <ExerciseRow
                  key={n}
                  name={n}
                  aside={<Icon name="swap" size={18} />}
                  onClick={() => {
                    setSwapping(false);
                    apply([change("replace", here.name, { replacement: n })], "today", null);
                  }}
                />
              ))}
            </div>
            {!similar.length && <p className="muted">Nothing close enough in the exercise list. Ask the coach below for an idea.</p>}
          </div>
        ) : (
          <div className="quick-actions">
            <button onClick={() => setSwapping(true)}>
              <Icon name="swap" size={18} /> Swap for similar
            </button>
            <button onClick={() => apply([change("remove", here.name)], "today", null)} disabled={hasSets && here.sets <= workout.sets.filter((s) => s.exercise === here.name && !s.isWarmup).length}>
              <Icon name="x" size={18} /> {hasSets ? "Skip the rest" : "Skip today"}
            </button>
            <button onClick={() => apply([change("move", here.name, { position: at })], "today", null)} disabled={at === 0}>
              <Icon name="arrowUp" size={18} /> Do earlier
            </button>
            <button onClick={() => apply([change("move", here.name, { position: at + 2 })], "today", null)} disabled={at === today.length - 1}>
              <Icon name="arrowDown" size={18} /> Do later
            </button>
            {inRoutine && (
              <button className="danger wide" onClick={() => apply([change("remove", here.name)], "routine", null)}>
                <Icon name="trash" size={18} /> Remove from my routine
              </button>
            )}
          </div>
        ))
      )}

      <div className="chat" style={{ marginTop: 16 }}>
        {turns.length === 0 && (
          <div className="row wrap">
            {(about
              ? ["What weight should I use today?", "This doesn't feel right. What else could I do?", "What should I focus on?"]
              : ["I only have 20 minutes left", "The rack is taken. What should I do first?", "I'm tired today. What can I cut?"]
            ).map((s) => (
              <button key={s} className="small" onClick={() => send(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
        {turns.map((t, i) => (
          <div key={i} style={{ display: "contents" }}>
            {(t.text || (busy && i === turns.length - 1)) && (
              <div className={`bubble ${t.role}`}>
                {t.about && <span className="bubble-about">{shortName(t.about)}</span>}
                {t.text || <span className="muted">Thinking…</span>}
              </div>
            )}
            {t.changes && (
              <ChangesCard
                turn={t}
                next={t.applied ? null : preview(t.changes.changes)}
                onApply={(scope) => apply(t.changes!.changes, scope, i)}
                onUndo={undo?.turn === i ? undoLast : undefined}
                disabled={busy}
              />
            )}
            {t.proposalError && <p className="error small">{t.proposalError}</p>}
          </div>
        ))}
        {error && <p className="error">{error}</p>}
      </div>

      <div className="composer">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
        >
          <input
            placeholder={about ? "Ask about this exercise" : "Ask about this workout"}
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
      <div ref={bottom} />
    </Sheet>
  );
}

function ChangesCard({
  turn,
  next,
  onApply,
  onUndo,
  disabled,
}: {
  turn: Turn;
  next: { today: PlannedExercise[] | null; routine: PlannedExercise[] | null } | null;
  onApply: (scope: Scope) => void;
  onUndo?: () => void;
  disabled: boolean;
}) {
  const p = turn.changes!;
  const lasting = p.scope === "routine";
  return (
    <div className="card stack coach-done" style={{ alignSelf: "stretch" }}>
      <div>
        {p.changes.map((c, i) => (
          <div key={i}>
            <strong>{describeChange(c)}</strong>
          </div>
        ))}
        {p.reason && <p className="muted small">{p.reason}</p>}
      </div>
      <div className="row wrap">
        {turn.applied ? (
          <span className="muted">{turn.applied === "routine" ? "Done today and in your routine." : "Done for today."}</span>
        ) : !next?.today && !next?.routine ? (
          <span className="muted">This no longer fits your workout.</span>
        ) : (
          <>
            {next.today && (
              <button className={`small${lasting && next.routine ? "" : " primary"}`} disabled={disabled} onClick={() => onApply("today")}>
                Just today
              </button>
            )}
            {next.routine && (
              <button className={`small${lasting || !next.today ? " primary" : ""}`} disabled={disabled} onClick={() => onApply("routine")}>
                {next.today ? "Today and my routine" : "Change my routine"}
              </button>
            )}
          </>
        )}
        {turn.applied && onUndo && (
          <button className="small" onClick={onUndo}>
            Undo
          </button>
        )}
      </div>
    </div>
  );
}
