"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { actions, useAppData } from "@/lib/store";
import { adHocExercise, knownExerciseNames } from "@/lib/exercises";
import { newId } from "@/lib/id";
import type { Routine, Station } from "@/lib/types";
import { coachAsk, fromDraft, toDraft, type DraftExercise } from "@/lib/routine-draft";
import { STATION_LABELS } from "@/lib/types";
import { ExercisePicker } from "./ExercisePicker";
import { ExerciseTile } from "./ExerciseAvatar";
import { Icon } from "./Icon";
import { equipment, shortName } from "./RoutineBlocks";

const SUPERSETS = ["", "A", "B", "C", "D"];

/** Create or edit a routine by hand: name it, pick exercises from the library, set sets and reps. */
export function RoutineEditor({ routine }: { routine?: Routine }) {
  const router = useRouter();
  const data = useAppData();
  const [name, setName] = useState(routine?.name ?? "");
  const [subtitle, setSubtitle] = useState(routine?.subtitle ?? "");
  const [items, setItems] = useState<DraftExercise[]>(() => (routine?.exercises ?? []).map(toDraft));
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!data) return null;

  const id = routine?.id ?? null;
  const names = knownExerciseNames([
    ...data.workouts.flatMap((w) => w.sets.map((s) => s.exercise)),
    ...data.routines.flatMap((r) => r.exercises.map((e) => e.name)),
  ]);

  function patch(i: number, p: Partial<DraftExercise>) {
    setItems(items.map((x, j) => (j === i ? { ...x, ...p } : x)));
  }
  function move(i: number, by: number) {
    const j = i + by;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    setItems(next);
  }

  /** Saves and returns the routine, or null when the name is missing. */
  function save(allowEmpty = false): Routine | null {
    if (!name.trim()) {
      setError("Give the routine a name.");
      return null;
    }
    if (!items.length && !allowEmpty) {
      setError("Add at least one exercise.");
      return null;
    }
    const rid = id ?? newId("r");
    const saved: Routine = {
      id: rid,
      name: name.trim(),
      subtitle: subtitle.trim() || undefined,
      exercises: items.map(fromDraft),
      origin: routine?.origin ?? "custom",
      createdAt: routine?.createdAt ?? new Date().toISOString(),
    };
    actions.saveRoutine(saved);
    return saved;
  }

  return (
    <div>
      <button className="ghost small back-btn" style={{ paddingLeft: 0 }} onClick={() => router.back()}>
        <Icon name="back" size={16} /> Cancel
      </button>
      <h1>{routine ? "Edit routine" : "New routine"}</h1>

      <div className="stack" style={{ marginTop: 14 }}>
        <label className="field">
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Push day" autoFocus={!routine} />
        </label>
        <label className="field">
          Day or note (optional)
          <input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} placeholder="e.g. Monday" />
        </label>
      </div>

      <h2>Exercises</h2>
      {!items.length && <p className="muted small">Pick exercises from the library. You can set sets and reps for each one.</p>}
      {items.map((e, i) => (
        <div className="card builder-ex" key={e.id}>
          <div className="ex-head">
            <ExerciseTile name={e.name} />
            <div className="grow">
              <h3>
                {e.superset && <span className="badge">{e.superset}</span>}
                {shortName(e.name)}
              </h3>
              {equipment(e.name) && <div className="muted small">{equipment(e.name)}</div>}
            </div>
            <button className="ghost icon" aria-label={`Move ${e.name} up`} disabled={i === 0} onClick={() => move(i, -1)}>
              <Icon name="arrowUp" size={18} />
            </button>
            <button className="ghost icon" aria-label={`Move ${e.name} down`} disabled={i === items.length - 1} onClick={() => move(i, 1)}>
              <Icon name="arrowDown" size={18} />
            </button>
            <button className="ghost icon danger" aria-label={`Remove ${e.name}`} onClick={() => setItems(items.filter((_, j) => j !== i))}>
              <Icon name="x" size={18} />
            </button>
          </div>
          <div className="ex-fields">
            <label className="field">
              Sets
              <input type="number" inputMode="numeric" min={1} max={20} value={e.sets} onChange={(ev) => patch(i, { sets: ev.target.value })} />
            </label>
            <label className="field">
              {e.measure === "seconds" ? "Secs from" : "Reps from"}
              <input type="number" inputMode="numeric" min={1} value={e.repMin} onChange={(ev) => patch(i, { repMin: ev.target.value })} />
            </label>
            <label className="field">
              to
              <input
                type="number"
                inputMode="numeric"
                min={1}
                placeholder="max"
                value={e.repMax}
                onChange={(ev) => patch(i, { repMax: ev.target.value })}
              />
            </label>
            <label className="field">
              RPE
              <input
                type="number"
                inputMode="decimal"
                min={5}
                max={10}
                step={0.5}
                placeholder="auto"
                value={e.targetRpe}
                onChange={(ev) => patch(i, { targetRpe: ev.target.value })}
              />
            </label>
          </div>
          <div className="ex-more">
            <label className="field">
              Station
              <select value={e.station} onChange={(ev) => patch(i, { station: ev.target.value as Station })}>
                {(Object.keys(STATION_LABELS) as Station[]).map((s) => (
                  <option key={s} value={s}>{STATION_LABELS[s]}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Superset
              <select value={e.superset} onChange={(ev) => patch(i, { superset: ev.target.value })}>
                {SUPERSETS.map((s) => (
                  <option key={s} value={s}>{s || "None"}</option>
                ))}
              </select>
            </label>
            <label className="field wide">
              Notes
              <input value={e.notes} onChange={(ev) => patch(i, { notes: ev.target.value })} placeholder="Optional, e.g. pause at the bottom" />
            </label>
          </div>
        </div>
      ))}

      <button className="block" style={{ marginTop: 12 }} onClick={() => setPicking(true)}>
        <Icon name="plus" size={18} /> Add exercise
      </button>
      <p className="muted small" style={{ marginTop: 8 }}>
        Leave &ldquo;to&rdquo; blank for as many as possible. Blank RPE uses your default from Goals.
      </p>

      <button
        className="ghost block"
        style={{ marginTop: 8 }}
        onClick={() => {
          const saved = save(true);
          if (saved) router.push(`/coach?replace=${encodeURIComponent(saved.id)}&ask=${encodeURIComponent(coachAsk(saved))}`);
        }}
      >
        <Icon name="spark" size={18} /> Ask the coach to help finish it
      </button>

      {error && <p className="error" role="alert">{error}</p>}
      <div className="builder-actions">
        <button
          className="primary block"
          onClick={() => {
            const saved = save();
            if (saved) router.replace(`/routines/${saved.id}`);
          }}
        >
          <Icon name="check" size={18} /> Save routine
        </button>
      </div>

      {picking && (
        <ExercisePicker
          names={names}
          exclude={items.map((x) => x.name)}
          addLabel="Add to routine"
          onClose={() => setPicking(false)}
          onAdd={(n) => {
            setItems([...items, toDraft(adHocExercise(n, newId("e")))]);
            setError(null);
            setPicking(false);
          }}
        />
      )}
    </div>
  );
}
