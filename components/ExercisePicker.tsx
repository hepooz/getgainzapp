"use client";

import { useMemo, useState } from "react";
import { findExercise, searchExercises } from "@/lib/exercises";
import { ExerciseThumb } from "./ExerciseDemo";
import { ExerciseHowTo, Sheet } from "./ExerciseSheet";
import { Icon } from "./Icon";
import { equipment, shortName } from "./RoutineBlocks";

/** One tappable exercise row with a thumbnail. */
export function ExerciseRow({ name, onClick, aside }: { name: string; onClick: () => void; aside?: React.ReactNode }) {
  const info = findExercise(name);
  return (
    <button className="ex-row" onClick={onClick}>
      <span className="ex-avatar thumb-tile">{info ? <ExerciseThumb demo={info.demo} /> : <Icon name="dumbbell" size={20} />}</span>
      <span className="grow">
        <span className="ex-row-name">{shortName(name)}</span>
        <span className="muted small">{[equipment(name), info?.muscles.slice(0, 2).join(", ")].filter(Boolean).join(" · ")}</span>
      </span>
      {aside}
    </button>
  );
}

/** Searchable list of exercises; `names` is everything the user is allowed to pick. */
export function ExerciseList({ names, onPick, exclude = [] }: { names: string[]; onPick: (name: string) => void; exclude?: string[] }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => searchExercises(names, q).filter((n) => !exclude.includes(n)), [names, q, exclude]);
  return (
    <div>
      <input type="search" placeholder="Search, e.g. curl, chest, cable" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search exercises" />
      <div className="ex-list">
        {shown.map((n) => <ExerciseRow key={n} name={n} onClick={() => onPick(n)} aside={<Icon name="chevron" size={18} />} />)}
        {!shown.length && <p className="muted" style={{ padding: "16px 4px" }}>No exercise matches &ldquo;{q}&rdquo;.</p>}
      </div>
    </div>
  );
}

/**
 * Add-exercise sheet for a workout. Tapping an exercise shows how to do it first,
 * with an Add button, so you can check it's the right one.
 */
export function ExercisePicker({
  names,
  exclude,
  onAdd,
  onClose,
  addLabel = "Add to workout",
}: {
  names: string[];
  exclude: string[];
  onAdd: (name: string) => void;
  onClose: () => void;
  addLabel?: string;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  return (
    <Sheet title="Add exercise" onClose={onClose}>
      {preview ? (
        <div>
          <button className="ghost small back-btn" onClick={() => setPreview(null)}>
            <Icon name="back" size={16} /> All exercises
          </button>
          <ExerciseHowTo name={preview} />
          <button className="primary block" style={{ marginTop: 16 }} onClick={() => onAdd(preview)}>
            <Icon name="plus" size={18} /> {addLabel}
          </button>
        </div>
      ) : (
        <>
          <h2 className="sheet-title">Add exercise</h2>
          <ExerciseList names={names} exclude={exclude} onPick={setPreview} />
        </>
      )}
    </Sheet>
  );
}
