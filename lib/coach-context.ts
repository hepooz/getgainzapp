import type { AppData, PlannedExercise, Workout } from "./types";
import { target } from "@/components/RoutineBlocks";
import { formatSet } from "./progress";
import { estimate1rm, insightFlags, musclesInOrder, sessionsOf, suggestNext, targetsFor, weekStart, weeklyVolume } from "./insights";

/** Every exercise name the user has logged or planned, including ones not in the library. */
export function usedExerciseNames(data: AppData): string[] {
  return [...new Set([...data.workouts.flatMap((w) => w.sets.map((s) => s.exercise)), ...data.routines.flatMap((r) => r.exercises.map((e) => e.name))])];
}

export function routinesText(data: AppData): string {
  return data.routines
    .map((r) => {
      const lines = r.exercises.map(
        (e) => `  - [${e.station}] ${e.superset ? `${e.superset}: ` : ""}${e.name} ${target(e)}${e.notes ? ` (${e.notes})` : ""}`,
      );
      return `${r.name}${r.subtitle ? ` (${r.subtitle})` : ""}:\n${lines.join("\n")}`;
    })
    .join("\n");
}

export function historyText(data: AppData, now = Date.now()): string {
  const since = now - 56 * 24 * 3600 * 1000;
  const recent = data.workouts.filter((w) => new Date(w.startedAt).getTime() >= since);
  const best = new Map<string, { set: string; score: number; rpe?: number; sessions: number }>();
  for (const w of recent) {
    const seen = new Set<string>();
    for (const s of w.sets) {
      if (s.isWarmup) continue;
      const score = s.weightKg > 0 ? estimate1rm(s.weightKg, s.reps ?? 0, s.rpe) : (s.reps ?? s.seconds ?? 0);
      const cur = best.get(s.exercise);
      const sessions = (cur?.sessions ?? 0) + (seen.has(s.exercise) ? 0 : 1);
      seen.add(s.exercise);
      if (!cur || score > cur.score) best.set(s.exercise, { set: formatSet(s), score, rpe: s.rpe, sessions });
      else cur.sessions = sessions;
    }
  }
  return [...best.entries()]
    .sort((a, b) => b[1].sessions - a[1].sessions)
    .map(([name, b]) => `- ${name}: best ${b.set}${b.rpe ? ` @RPE ${b.rpe}` : ""}, ${b.sessions} sessions`)
    .join("\n");
}

/** Priorities, weekly targets, this week's volume and the current flags, for the coach. */
export function insightsText(data: AppData, now = new Date()): string {
  const st = data.settings;
  const volume = weeklyVolume(data.workouts, weekStart(now), st);
  const lines = [
    `Priority muscles: ${st.priorityMuscles.length ? st.priorityMuscles.join(", ") : "none picked (every muscle on the standard target)"}`,
    "Weekly hard sets this week so far / target:",
    ...musclesInOrder(st).map((m) => {
      const t = targetsFor(m, st);
      return `  - ${m}: ${volume[m]} / ${t.min}-${t.max} (${t.tier})`;
    }),
  ];
  const { flags } = insightFlags(data.workouts, st, now);
  lines.push(flags.length ? "Current flags, worst first:" : "Current flags: none");
  for (const f of flags.slice(0, 8)) lines.push(`  - ${f.title}. ${f.detail}`);
  return lines.join("\n");
}

/** Today's exercises in order, with what's done, last time's sets and the app's suggestion. */
export function workoutText(data: AppData, workout: Workout, today: PlannedExercise[], now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - new Date(workout.startedAt).getTime()) / 60_000));
  const lines = today.map((e, i) => {
    const done = workout.sets.filter((s) => s.exercise === e.name && !s.isWarmup);
    const { sessions } = sessionsOf(data.workouts, e.name, workout.id);
    const last = sessions.at(-1);
    const next = suggestNext(e, sessions, data.settings);
    return [
      `${i + 1}. [${e.station}] ${e.superset ? `${e.superset}: ` : ""}${e.name} ${target(e)}${e.notes ? ` (${e.notes})` : ""}`,
      `done today: ${done.length ? done.map((s) => `${formatSet(s)}${s.rpe ? ` @RPE ${s.rpe}` : ""}`).join(", ") : "nothing yet"}`,
      last ? `last time: ${last.sets.map(formatSet).join(", ")}` : "never logged before",
      ...(next ? [`app suggests: ${next.reason}`] : []),
    ].join("; ");
  });
  return `${workout.name}, ${minutes} minutes in.\n${lines.join("\n") || "(no exercises yet)"}`;
}
