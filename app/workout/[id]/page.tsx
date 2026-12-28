"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { actions, useAppData } from "@/lib/store";
import { equipment, shortName, target } from "@/components/RoutineBlocks";
import { ExerciseAvatar } from "@/components/ExerciseAvatar";
import { ExercisePicker } from "@/components/ExercisePicker";
import { ExerciseSheet } from "@/components/ExerciseSheet";
import { PlateCalculator } from "@/components/PlateCalculator";
import { RpeKeypad, SET_FIELD } from "@/components/RpeKeypad";
import { WorkoutCoach } from "@/components/WorkoutCoach";
import { usedExerciseNames } from "@/lib/coach-context";
import { useDayPlan } from "@/lib/day-plan";
import { adHocExercise, knownExerciseNames } from "@/lib/exercises";
import { Icon } from "@/components/Icon";
import { sessionsOf, suggestNext, type Suggestion } from "@/lib/insights";
import { equipmentFor, guessEquipment, musclesFor } from "@/lib/muscles";
import { insertAtStation, stationRuns, todaysExercises } from "@/lib/workout-plan";
import { MUSCLES, STATION_LABELS, type LoggedSet, type Muscle, type PlannedExercise, type Settings, type Workout } from "@/lib/types";

const REST_KEY = "get-gainz:rest";
const DEFAULT_REST = 90;

interface Rest {
  workoutId: string;
  endsAt: number;
  total: number;
}

/** Re-renders every second while mounted. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function clock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

function prevLabel(s: LoggedSet | undefined, seconds: boolean): string {
  if (!s) return "–";
  const load = s.weightKg > 0 ? `${s.weightKg}` : "BW";
  return `${load} × ${(seconds ? s.seconds : s.reps) ?? 0}${seconds ? "s" : ""}`;
}

type Draft = { kg: string; count: string; rpe: string; warm?: boolean };
const EMPTY: Draft = { kg: "", count: "", rpe: "" };
type Hint = { weightKg: number; count: number };

/** Asks once which muscle an exercise works when the app doesn't know it. */
function MusclePrompt({ name, settings }: { name: string; settings: Settings }) {
  return (
    <label className="muscle-prompt small">
      <span className="muted">Which muscle does this mostly work?</span>
      <select
        defaultValue=""
        onChange={(e) => {
          const m = e.target.value as Muscle;
          if (!m) return;
          actions.updateSettings({
            exerciseMuscles: {
              ...settings.exerciseMuscles,
              [name]: { primary: [m], secondary: [], equipment: guessEquipment(name), compound: false },
            },
          });
        }}
      >
        <option value="">Pick one</option>
        {MUSCLES.map((m) => (
          <option key={m}>{m}</option>
        ))}
      </select>
    </label>
  );
}

function ExerciseCard({
  workout,
  exercise,
  history,
  next,
  settings,
  rpeRow,
  onRpeRow,
  onLogged,
  onAskCoach,
}: {
  workout: Workout;
  exercise: PlannedExercise;
  /** Working sets from the last session of this exercise. */
  history: LoggedSet[];
  /** The smart suggestion for today, if there's any history. */
  next: Suggestion | null;
  settings: Settings;
  /** The row whose RPE keypad is open, or null. Only one is open on the page at a time. */
  rpeRow: number | null;
  onRpeRow: (row: number | null) => void;
  onLogged: () => void;
  /** Opens the coach on this exercise. Left out once the workout is finished. */
  onAskCoach?: () => void;
}) {
  const logged = workout.sets.filter((s) => s.exercise === exercise.name).sort((a, b) => a.setOrder - b.setOrder);
  const workingDone = logged.filter((s) => !s.isWarmup);
  const warmups = logged.length - workingDone.length;
  const seconds = exercise.measure === "seconds";
  const [extraRows, setExtraRows] = useState(0);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [howTo, setHowTo] = useState(false);
  const [plates, setPlates] = useState(false);
  const rpeField = useRef<HTMLButtonElement>(null);
  const repsField = useRef<HTMLInputElement>(null);
  const rows = Math.max(exercise.sets + warmups, logged.length) + extraRows;
  const complete = workingDone.length >= exercise.sets;
  const unknown = !musclesFor(exercise.name, settings);

  // Grey placeholders hold the suggested weight and reps; tapping the check accepts them.
  // Once a working set is logged today, its weight carries to the next sets.
  function suggestion(): Hint | undefined {
    const today = workingDone.at(-1);
    const count = (s: LoggedSet) => (seconds ? s.seconds : s.reps) ?? 0;
    if (next) return { weightKg: today?.weightKg ?? next.weightKg, count: next.count };
    const past = history[workingDone.length] ?? history.at(-1);
    if (past) return { weightKg: today?.weightKg ?? past.weightKg, count: count(past) };
    return today ? { weightKg: today.weightKg, count: count(today) } : undefined;
  }

  function setDraft(i: number, patch: Partial<Draft>) {
    setDrafts((d) => ({ ...d, [i]: { ...EMPTY, ...d[i], ...patch } }));
  }

  function log(i: number) {
    const d = drafts[i] ?? EMPTY;
    const hint = suggestion();
    const n = Number(d.count || (hint ? hint.count : ""));
    if (!Number.isFinite(n) || n <= 0) {
      // Nothing to log without reps, so take the user there.
      if (rpeRow === i) repsField.current?.focus();
      return;
    }
    const kg = d.kg !== "" ? Number(d.kg) : (hint?.weightKg ?? 0);
    actions.logSet(workout.id, {
      exercise: exercise.name,
      setOrder: logged.length + 1,
      weightKg: Number.isFinite(kg) ? kg : 0,
      reps: seconds ? undefined : n,
      seconds: seconds ? n : undefined,
      rpe: d.rpe ? Number(d.rpe) : undefined,
      isWarmup: d.warm || undefined,
      supersetId: exercise.superset ? `${workout.id}-${exercise.station}-${exercise.superset}` : undefined,
    });
    setDrafts((all) => {
      const next = { ...all };
      delete next[i];
      return next;
    });
    if (extraRows > 0 && logged.length + 1 > exercise.sets + warmups) setExtraRows((x) => Math.max(0, x - 1));
    onRpeRow(null);
    onLogged();
  }

  function openPlates() {
    onRpeRow(null);
    setPlates(true);
  }

  return (
    <div className={`card ex-card${complete ? " complete" : ""}`}>
      <div className="ex-head">
        <ExerciseAvatar name={exercise.name} complete={complete} onClick={() => setHowTo(true)} />
        <div className="grow">
          <h3>
            {exercise.superset && <span className="badge">{exercise.superset}</span>}
            <button className="link-btn" onClick={() => setHowTo(true)}>{shortName(exercise.name)}</button>
          </h3>
          <div className="muted small">
            {[equipment(exercise.name), target(exercise), `${Math.min(workingDone.length, exercise.sets)}/${exercise.sets} done`]
              .filter(Boolean)
              .join(" · ")}
          </div>
        </div>
        {onAskCoach && (
          <button className="ghost icon coach-btn" onClick={onAskCoach} aria-label={`Ask the coach about ${exercise.name}`}>
            <Icon name="spark" size={20} />
          </button>
        )}
      </div>
      {next && !complete && (
        <p className="suggest small">
          <Icon name="spark" size={14} /> {next.reason}
        </p>
      )}
      {exercise.notes && <p className="ex-note">{exercise.notes}</p>}
      {unknown && <MusclePrompt name={exercise.name} settings={settings} />}
      {howTo && <ExerciseSheet name={exercise.name} onClose={() => setHowTo(false)} />}

      <div className="sets" role="table" aria-label={`${exercise.name} sets`}>
        <div className="set-row head" role="row">
          <span style={{ textAlign: "center" }}>Set</span>
          <span>Previous</span>
          <span>kg</span>
          <span>{seconds ? "Secs" : "Reps"}</span>
          <span>RPE</span>
          <span style={{ textAlign: "center" }}>
            <Icon name="check" size={14} stroke={3} />
          </span>
        </div>
        {Array.from({ length: rows }, (_, i) => {
          const done = logged[i];
          // "Previous" lines up working sets with last time's working sets.
          const warmBefore = logged.slice(0, i).filter((s) => s.isWarmup).length;
          const prev = history[i - warmBefore];
          if (done) {
            return (
              <div className={`set-row done${done.isWarmup ? " warm" : ""}`} role="row" key={done.id}>
                <button
                  className="idx"
                  aria-label={done.isWarmup ? `Set ${i + 1} is a warm-up. Make it a working set` : `Mark set ${i + 1} as a warm-up`}
                  aria-pressed={Boolean(done.isWarmup)}
                  onClick={() => actions.updateSet(workout.id, done.id, { isWarmup: done.isWarmup ? undefined : true })}
                >
                  {done.isWarmup ? "W" : i + 1}
                </button>
                <span className="prev">{done.isWarmup ? "–" : prevLabel(prev, seconds)}</span>
                <input readOnly tabIndex={-1} value={done.weightKg > 0 ? done.weightKg : "BW"} aria-label="kg" />
                <input readOnly tabIndex={-1} value={(seconds ? done.seconds : done.reps) ?? ""} aria-label={seconds ? "seconds" : "reps"} />
                <input readOnly tabIndex={-1} value={done.rpe ?? ""} aria-label="RPE" />
                <button
                  className="check"
                  aria-label={`Undo set ${i + 1}`}
                  aria-pressed="true"
                  onClick={() => actions.removeSet(workout.id, done.id)}
                >
                  <Icon name="check" size={20} stroke={3} />
                </button>
              </div>
            );
          }
          const d = drafts[i] ?? EMPTY;
          const hint = d.warm ? undefined : suggestion();
          const isNext = i === logged.length;
          return (
            <form
              className={`set-row${d.warm ? " warm" : ""}`}
              role="row"
              key={`p${i}`}
              onSubmit={(e) => {
                e.preventDefault();
                if (isNext) log(i);
              }}
            >
              <button
                type="button"
                className="idx"
                aria-label={d.warm ? `Set ${i + 1} is a warm-up. Make it a working set` : `Mark set ${i + 1} as a warm-up`}
                aria-pressed={Boolean(d.warm)}
                onClick={() => setDraft(i, { warm: !d.warm })}
              >
                {d.warm ? "W" : i + 1}
              </button>
              <span className="prev">{d.warm ? "–" : prevLabel(prev, seconds)}</span>
              <input
                inputMode="decimal"
                type="number"
                step="0.25"
                min="0"
                aria-label={`Set ${i + 1} kg`}
                placeholder={hint ? String(hint.weightKg || "0") : "0"}
                {...SET_FIELD}
                onFocus={() => onRpeRow(null)}
                value={d.kg}
                onChange={(e) => setDraft(i, { kg: e.target.value })}
              />
              <input
                inputMode="numeric"
                type="number"
                min="1"
                aria-label={`Set ${i + 1} ${seconds ? "seconds" : "reps"}`}
                placeholder={hint ? String(hint.count) : d.warm ? "" : String(exercise.repMin)}
                {...SET_FIELD}
                ref={rpeRow === i ? repsField : undefined}
                onFocus={() => onRpeRow(null)}
                value={d.count}
                onChange={(e) => setDraft(i, { count: e.target.value })}
              />
              <button
                type="button"
                className={`rpe-field${d.rpe ? "" : " empty"}`}
                aria-label={`Set ${i + 1} RPE${d.rpe ? `, ${d.rpe}` : ""}`}
                aria-expanded={rpeRow === i}
                {...SET_FIELD}
                ref={rpeRow === i ? rpeField : undefined}
                onClick={() => onRpeRow(i)}
              >
                {d.rpe || "–"}
              </button>
              <button className="check" type="submit" disabled={!isNext} aria-label={`Log ${d.warm ? "warm-up " : ""}set ${i + 1}`}>
                <Icon name="check" size={20} stroke={3} />
              </button>
            </form>
          );
        })}
      </div>
      <div className="row">
        {equipmentFor(exercise.name, settings) === "barbell" && (
          <button className="add-set" onClick={openPlates} aria-label={`Plate calculator for ${exercise.name}`}>
            <Icon name="plates" size={18} /> Plates
          </button>
        )}
        <button className="add-set" onClick={() => setExtraRows((x) => x + 1)}>
          <Icon name="plus" size={16} /> Add set
        </button>
      </div>
      {plates && (
        <PlateCalculator
          initialKg={Number(drafts[logged.length]?.kg) || (drafts[logged.length]?.warm ? 0 : suggestion()?.weightKg) || 0}
          setNumber={logged.length + 1}
          settings={settings}
          onUse={(kg) => {
            // With every set logged there's no row to fill, so add one.
            if (logged.length >= rows) setExtraRows((x) => x + 1);
            setDraft(logged.length, { kg: String(kg) });
            setPlates(false);
          }}
          onClose={() => setPlates(false)}
        />
      )}
      {rpeRow !== null && rpeRow >= logged.length && rpeRow < rows && (
        <RpeKeypad
          field={rpeField}
          setNumber={rpeRow + 1}
          value={drafts[rpeRow]?.rpe ?? ""}
          seconds={seconds}
          canLog={rpeRow === logged.length}
          onChange={(rpe) => setDraft(rpeRow, { rpe })}
          onLog={() => log(rpeRow)}
          onAddSet={() => setExtraRows((x) => x + 1)}
          onClose={() => onRpeRow(null)}
        />
      )}
    </div>
  );
}

function RestTimer({ rest, now, onChange }: { rest: Rest; now: number; onChange: (r: Rest | null) => void }) {
  const left = Math.ceil((rest.endsAt - now) / 1000);
  const over = left <= 0;
  useEffect(() => {
    if (over && typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.([180, 80, 180]);
  }, [over]);
  const pct = over ? 100 : Math.min(100, ((rest.total - left) / rest.total) * 100);
  return (
    <div className={`rest${over ? " over" : ""}`} role="timer" aria-live="polite">
      <Icon name="timer" size={22} />
      <div className="grow">
        <div className="eyebrow">{over ? "Rest done, next set" : "Rest"}</div>
        <div className="time">{over ? clock(-left) : clock(left)}</div>
      </div>
      {!over && (
        <>
          <button className="small" onClick={() => onChange({ ...rest, endsAt: rest.endsAt - 15000, total: Math.max(15, rest.total - 15) })}>
            −15
          </button>
          <button className="small" onClick={() => onChange({ ...rest, endsAt: rest.endsAt + 15000, total: rest.total + 15 })}>
            +15
          </button>
        </>
      )}
      <button className="small primary" onClick={() => onChange(null)}>
        {over ? "Done" : "Skip"}
      </button>
      <div className="bar" style={{ width: `${pct}%` }} />
    </div>
  );
}

export default function WorkoutPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const data = useAppData();
  const now = useNow();
  const [dayPlan, setDayPlan] = useDayPlan(id);
  /** Who the coach was opened for: an exercise, or null for the whole workout. */
  const [coach, setCoach] = useState<{ about: string | null } | null>(null);
  const [picking, setPicking] = useState(false);
  /** The set whose RPE keypad is open. */
  const [rpeFor, setRpeFor] = useState<{ exerciseId: string; row: number } | null>(null);
  const [rest, setRestState] = useState<Rest | null>(null);

  // Keep the rest timer across reloads (phones often reload a backgrounded tab).
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(REST_KEY) ?? "null") as Rest | null;
      if (saved && saved.workoutId === id && saved.endsAt > Date.now() - 60_000) setRestState(saved);
    } catch {}
  }, [id]);
  function setRest(r: Rest | null) {
    setRestState(r);
    if (r) localStorage.setItem(REST_KEY, JSON.stringify(r));
    else localStorage.removeItem(REST_KEY);
  }

  if (!data) return null;
  const workout = data.workouts.find((w) => w.id === id);
  if (!workout) return <p>Workout not found. <Link href="/">Back</Link></p>;
  const routine = data.routines.find((r) => r.id === workout.routineId);

  const all = todaysExercises(workout, routine, dayPlan);
  const finished = Boolean(workout.finishedAt);
  const totalPlanned = all.reduce((n, e) => n + e.sets, 0);
  const end = workout.finishedAt ? new Date(workout.finishedAt).getTime() : now;
  const elapsed = (end - new Date(workout.startedAt).getTime()) / 1000;
  const volume = workout.sets.reduce((n, s) => n + s.weightKg * (s.reps ?? 0), 0);

  return (
    <div>
      <div className="workout-bar">
        <div className="row between">
          <Link href="/" className="back" aria-label="Back to Train">
            <Icon name="back" size={20} />
          </Link>
          <div className="grow" style={{ textAlign: "center" }}>
            <div className="clock">{clock(elapsed)}</div>
            <div className="muted small" style={{ marginTop: -2 }}>{finished ? "Finished" : "Elapsed"}</div>
          </div>
          {!finished ? (
            <div className="row">
              <button className="ghost icon coach-btn" onClick={() => setCoach({ about: null })} aria-label="Ask the coach about this workout">
                <Icon name="spark" size={22} />
              </button>
              <button
                className="small primary"
                onClick={() => {
                  setRest(null);
                  actions.finishWorkout(workout.id);
                  router.push("/progress");
                }}
              >
                Finish
              </button>
            </div>
          ) : (
            <span style={{ width: 64 }} />
          )}
        </div>
        <div className="progress-track" aria-hidden="true">
          <div style={{ width: `${totalPlanned ? Math.min(100, (workout.sets.length / totalPlanned) * 100) : 0}%` }} />
        </div>
      </div>

      <h1 style={{ marginTop: 18 }}>{workout.name}</h1>
      <div className="row wrap" style={{ marginTop: 8 }}>
        <span className="pill num">{workout.sets.length}{totalPlanned ? `/${totalPlanned}` : ""} sets</span>
        <span className="pill num">{Math.round(volume).toLocaleString()} kg volume</span>
        <span className="pill">Started {new Date(workout.startedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
      </div>
      <p className="muted small" style={{ marginTop: 10 }}>If the rack is taken when you arrive, start with the bench block.</p>

      {stationRuns(all).map((b, i) => (
        <section key={`${i}-${b.station}`}>
          <div className="station-title">{STATION_LABELS[b.station]}</div>
          <div className="stack">
            {b.items.map((e) => {
              const { sessions } = sessionsOf(data.workouts, e.name, workout.id);
              return (
                <ExerciseCard
                  key={e.id}
                  workout={workout}
                  exercise={e}
                  history={sessions.at(-1)?.sets ?? []}
                  next={suggestNext(e, sessions, data.settings)}
                  settings={data.settings}
                  rpeRow={rpeFor?.exerciseId === e.id ? rpeFor.row : null}
                  onRpeRow={(row) => setRpeFor(row === null ? null : { exerciseId: e.id, row })}
                  onLogged={() => setRest({ workoutId: workout.id, endsAt: Date.now() + DEFAULT_REST * 1000, total: DEFAULT_REST })}
                  onAskCoach={finished ? undefined : () => setCoach({ about: e.name })}
                />
              );
            })}
          </div>
        </section>
      ))}

      {!finished && (
        <button className="block add-exercise" style={{ marginTop: 24 }} onClick={() => setPicking(true)}>
          <Icon name="plus" size={18} /> Add exercise
        </button>
      )}
      {picking && (
        <ExercisePicker
          names={knownExerciseNames(usedExerciseNames(data))}
          exclude={all.map((x) => x.name)}
          onClose={() => setPicking(false)}
          onAdd={(name) => {
            if (!all.some((x) => x.name === name)) setDayPlan(insertAtStation(all, adHocExercise(name, `extra-${name}`)));
            setPicking(false);
          }}
        />
      )}

      {coach && !finished && (
        <WorkoutCoach
          data={data}
          workout={workout}
          routine={routine}
          today={all}
          about={coach.about}
          onChangeToday={setDayPlan}
          onClose={() => setCoach(null)}
        />
      )}

      <div className="stack" style={{ marginTop: 20 }}>
        {!finished && (
          <button
            className="primary block"
            onClick={() => {
              setRest(null);
              actions.finishWorkout(workout.id);
              router.push("/progress");
            }}
          >
            Finish workout
          </button>
        )}
        <button
          className="ghost danger block"
          onClick={() => {
            if (confirm("Discard this workout and its sets?")) {
              setRest(null);
              setDayPlan(null);
              actions.discardWorkout(workout.id);
              router.push("/");
            }
          }}
        >
          Discard workout
        </button>
      </div>

      {rest && rest.workoutId === workout.id && !finished && <RestTimer rest={rest} now={now} onChange={setRest} />}
    </div>
  );
}
