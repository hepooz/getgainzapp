"use client";

import { useState } from "react";
import { findExercise } from "@/lib/exercises";
import { ExerciseSheet } from "./ExerciseSheet";
import { ExerciseThumb } from "./ExerciseDemo";
import { Icon } from "./Icon";
import { monogram } from "./RoutineBlocks";

/** The exercise tile: a demo thumbnail that opens the how-to. Shows a tick once done. */
export function ExerciseAvatar({ name, complete, onClick }: { name: string; complete?: boolean; onClick: () => void }) {
  const info = findExercise(name);
  return (
    <button className="ex-avatar thumb-tile" onClick={onClick} aria-label={`How to do ${name}`}>
      {info ? <ExerciseThumb demo={info.demo} /> : monogram(name)}
      {complete && (
        <span className="done-dot" aria-hidden="true">
          <Icon name="check" size={12} stroke={3.4} />
        </span>
      )}
    </button>
  );
}

/** An exercise tile that opens its own how-to sheet, for lists outside the workout screen. */
export function ExerciseTile({ name }: { name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <ExerciseAvatar name={name} onClick={() => setOpen(true)} />
      {open && <ExerciseSheet name={name} onClose={() => setOpen(false)} />}
    </>
  );
}
