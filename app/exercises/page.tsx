"use client";

import { useState } from "react";
import { useAppData } from "@/lib/store";
import { EXERCISES, knownExerciseNames } from "@/lib/exercises";
import { ExerciseList } from "@/components/ExercisePicker";
import { ExerciseSheet } from "@/components/ExerciseSheet";

export default function ExercisesPage() {
  const data = useAppData();
  const [open, setOpen] = useState<string | null>(null);
  const names = knownExerciseNames(data ? data.workouts.flatMap((w) => w.sets.map((s) => s.exercise)) : []);
  return (
    <div>
      <h1>Exercises</h1>
      <p className="muted" style={{ margin: "4px 0 14px" }}>
        {EXERCISES.length} exercises with a demo and how-to. Tap one to see how it&apos;s done.
      </p>
      <ExerciseList names={names} onPick={setOpen} />
      {open && <ExerciseSheet name={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
