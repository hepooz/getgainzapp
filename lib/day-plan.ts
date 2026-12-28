"use client";

import { useEffect, useState } from "react";
import type { PlannedExercise } from "./types";

// Today's changed exercise list for each workout, kept on this device only (like
// the rest timer). Logged sets sync as usual, and so do changes to the routine.

const KEY = "get-gainz:day-plans";
const KEEP = 30;

type Plans = [workoutId: string, list: PlannedExercise[]][];

function readPlans(): Plans {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function savePlan(workoutId: string, list: PlannedExercise[] | null) {
  const others = readPlans().filter(([id]) => id !== workoutId);
  localStorage.setItem(KEY, JSON.stringify(list ? [...others, [workoutId, list]].slice(-KEEP) : others));
}

/** The changed list for a workout (null while it still follows the routine) and a setter. */
export function useDayPlan(workoutId: string): [PlannedExercise[] | null, (list: PlannedExercise[] | null) => void] {
  const [list, setList] = useState<PlannedExercise[] | null>(null);
  useEffect(() => setList(readPlans().find(([id]) => id === workoutId)?.[1] ?? null), [workoutId]);
  return [
    list,
    (next) => {
      setList(next);
      savePlan(workoutId, next);
    },
  ];
}
