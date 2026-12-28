import type { LoggedSet, Workout } from "./types";
import { metricOf, setScore, working } from "./insights.ts";

/** Epley estimated one-rep max. The charts use estimate1rm in insights.ts, which also reads RPE. */
export function e1rm(weightKg: number, reps: number): number {
  if (reps <= 0) return 0;
  if (reps === 1) return weightKg;
  return weightKg * (1 + reps / 30);
}

export interface ProgressPoint {
  date: string;
  /** e1RM in kg for loaded lifts, best reps for bodyweight lifts, best seconds for holds. */
  value: number;
  bestSet: LoggedSet;
}

export type ProgressMetric = "e1rm" | "reps" | "seconds";

export const metricFor = metricOf;

export function exerciseNames(workouts: Workout[]): string[] {
  const counts = new Map<string, number>();
  for (const w of workouts) for (const s of w.sets) counts.set(s.exercise, (counts.get(s.exercise) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([n]) => n);
}

/** One point per workout: the best working set of that exercise (warm-ups are skipped). */
export function progressFor(workouts: Workout[], exercise: string): { metric: ProgressMetric; points: ProgressPoint[] } {
  const all = working(workouts.flatMap((w) => w.sets.filter((s) => s.exercise === exercise)));
  const metric = metricFor(all);
  const points: ProgressPoint[] = [];
  for (const w of [...workouts].sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    const sets = working(w.sets.filter((s) => s.exercise === exercise));
    if (!sets.length) continue;
    const best = sets.reduce((a, b) => (setScore(b, metric) > setScore(a, metric) ? b : a));
    const value = setScore(best, metric);
    if (value > 0) points.push({ date: w.startedAt, value: Math.round(value * 10) / 10, bestSet: best });
  }
  return { metric, points };
}

/** The most recent sets logged for an exercise, for "last time" hints. */
export function lastSets(workouts: Workout[], exercise: string, excludeWorkoutId?: string): LoggedSet[] {
  const sorted = [...workouts]
    .filter((w) => w.id !== excludeWorkoutId)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  for (const w of sorted) {
    const sets = w.sets.filter((s) => s.exercise === exercise);
    if (sets.length) return sets.sort((a, b) => a.setOrder - b.setOrder);
  }
  return [];
}

export function formatSet(s: LoggedSet): string {
  const load = s.weightKg > 0 ? `${s.weightKg} kg` : "BW";
  if (s.seconds && !s.reps) return `${load} x ${s.seconds}s`;
  return `${load} x ${s.reps ?? 0}`;
}
