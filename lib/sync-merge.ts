// Pure helpers for syncing AppData with the Supabase tables in
// supabase/migrations. No network or browser code here, so it can be unit tested.

import { normalizeSettings, normalizeSource } from "./settings.ts";
import type { AppData, LoggedSet, PlannedExercise, Routine, Workout } from "./types.ts";

// ---------- Row shapes (match the SQL) ----------

export interface ProfileRow {
  user_id: string;
  about: string | null;
  settings: unknown;
  active_workout_id: string | null;
  data_version: number;
}

export interface RoutineRow {
  user_id: string;
  id: string;
  name: string;
  subtitle: string | null;
  exercises: PlannedExercise[];
  origin: Routine["origin"];
  position: number;
  created_at: string;
}

export interface WorkoutRow {
  user_id: string;
  id: string;
  name: string;
  routine_id: string | null;
  started_at: string;
  finished_at: string | null;
  source: Workout["source"];
}

export interface SetRow {
  user_id: string;
  workout_id: string;
  id: string;
  exercise: string;
  set_order: number;
  weight_kg: number;
  reps: number | null;
  seconds: number | null;
  rpe: number | null;
  superset_id: string | null;
  notes: string | null;
  is_warmup: boolean;
}

/** Everything a user has on the server, as fetched. */
export interface RemoteData {
  profile: ProfileRow | null;
  routines: RoutineRow[];
  workouts: WorkoutRow[];
  sets: SetRow[];
}

// ---------- Row <-> app conversions ----------

const iso = (s: string) => {
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? s : d.toISOString();
};
const opt = <T>(v: T | null | undefined): T | undefined => (v === null || v === undefined ? undefined : v);
const optNum = (v: unknown): number | undefined => (v === null || v === undefined ? undefined : Number(v));

export function routineToRow(userId: string, r: Routine, position: number): RoutineRow {
  return {
    user_id: userId,
    id: r.id,
    name: r.name,
    subtitle: r.subtitle ?? null,
    exercises: r.exercises,
    origin: r.origin,
    position,
    created_at: r.createdAt,
  };
}

export function rowToRoutine(row: RoutineRow): Routine {
  return {
    id: row.id,
    name: row.name,
    subtitle: opt(row.subtitle),
    exercises: Array.isArray(row.exercises) ? row.exercises : [],
    origin: row.origin,
    createdAt: iso(row.created_at),
  };
}

export function workoutToRow(userId: string, w: Workout): WorkoutRow {
  return {
    user_id: userId,
    id: w.id,
    name: w.name,
    routine_id: w.routineId ?? null,
    started_at: w.startedAt,
    finished_at: w.finishedAt ?? null,
    source: w.source,
  };
}

export function setToRow(userId: string, workoutId: string, s: LoggedSet): SetRow {
  return {
    user_id: userId,
    workout_id: workoutId,
    id: s.id,
    exercise: s.exercise,
    set_order: Math.round(s.setOrder),
    weight_kg: s.weightKg,
    reps: s.reps ?? null,
    seconds: s.seconds ?? null,
    rpe: s.rpe ?? null,
    superset_id: s.supersetId ?? null,
    notes: s.notes ?? null,
    is_warmup: s.isWarmup === true,
  };
}

export function rowToSet(row: SetRow): LoggedSet {
  return {
    id: row.id,
    exercise: row.exercise,
    setOrder: Number(row.set_order),
    weightKg: Number(row.weight_kg),
    reps: optNum(row.reps),
    seconds: optNum(row.seconds),
    rpe: optNum(row.rpe),
    supersetId: opt(row.superset_id),
    notes: opt(row.notes),
    isWarmup: row.is_warmup || undefined,
  };
}

/** Turns fetched rows into AppData. Returns null when the user has nothing on the server yet. */
export function remoteToAppData(remote: RemoteData): AppData | null {
  if (!remote.profile && !remote.routines.length && !remote.workouts.length) return null;
  const setsByWorkout = new Map<string, LoggedSet[]>();
  for (const row of remote.sets) {
    const list = setsByWorkout.get(row.workout_id) ?? [];
    list.push(rowToSet(row));
    setsByWorkout.set(row.workout_id, list);
  }
  const workouts: Workout[] = remote.workouts
    .map((row) => ({
      id: row.id,
      name: row.name,
      routineId: opt(row.routine_id),
      startedAt: iso(row.started_at),
      finishedAt: row.finished_at ? iso(row.finished_at) : undefined,
      sets: (setsByWorkout.get(row.id) ?? []).sort((a, b) => a.setOrder - b.setOrder),
      source: normalizeSource(row.source),
    }))
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  return {
    version: 2,
    settings: normalizeSettings(remote.profile?.settings),
    routines: [...remote.routines].sort((a, b) => a.position - b.position).map(rowToRoutine),
    workouts,
    activeWorkoutId: opt(remote.profile?.active_workout_id),
    profile: opt(remote.profile?.about),
  };
}

// ---------- Comparing ----------

/** JSON with sorted keys, undefined/null dropped and dates normalized, so equal data compares equal. */
export function canon(v: unknown): string {
  return JSON.stringify(v, (_k, val) => {
    if (val === null) return undefined;
    if (typeof val === "string" && /^\d{4}-\d{2}-\d{2}T/.test(val)) return iso(val);
    if (val && typeof val === "object" && !Array.isArray(val)) {
      return Object.fromEntries(
        Object.keys(val)
          .sort()
          .filter((k) => val[k] !== undefined && val[k] !== null)
          .map((k) => [k, val[k]]),
      );
    }
    return val;
  });
}

const same = (a: unknown, b: unknown) => canon(a) === canon(b);
const byId = <T extends { id: string }>(xs: T[]) => new Map(xs.map((x) => [x.id, x]));

// ---------- Three-way merge ----------

/**
 * Merges this device's data with the server's.
 *
 * `base` is what this device last synced (null on first sync for this user on
 * this device). Anything changed locally since `base` wins; everything else
 * comes from the server, so edits and deletes made on other devices arrive here.
 * On first sync the server wins for anything both sides have, and items only
 * this device has are added.
 */
export function mergeAppData(local: AppData, base: AppData | null, remote: AppData | null): AppData {
  if (!remote) return local;
  if (!base) {
    return {
      ...remote,
      routines: unionPreferFirst(remote.routines, local.routines),
      workouts: unionPreferFirst(remote.workouts, local.workouts),
    };
  }
  const pick = <T>(l: T, b: T, r: T): T => (same(l, b) ? r : l);
  return {
    version: 2,
    settings: pick(local.settings, base.settings, remote.settings),
    profile: pick(local.profile, base.profile, remote.profile),
    activeWorkoutId: pick(local.activeWorkoutId, base.activeWorkoutId, remote.activeWorkoutId),
    routines: mergeList(local.routines, base.routines, remote.routines),
    workouts: mergeList(local.workouts, base.workouts, remote.workouts),
  };
}

function unionPreferFirst<T extends { id: string }>(first: T[], second: T[]): T[] {
  const have = new Set(first.map((x) => x.id));
  return [...first, ...second.filter((x) => !have.has(x.id))];
}

function mergeList<T extends { id: string }>(local: T[], base: T[], remote: T[]): T[] {
  const baseMap = byId(base);
  const localMap = byId(local);
  const out = byId(remote);
  for (const item of local) {
    const was = baseMap.get(item.id);
    if (!was || !same(was, item)) out.set(item.id, item); // added or edited here
  }
  for (const id of baseMap.keys()) {
    if (!localMap.has(id)) out.delete(id); // deleted here
  }
  // Keep local order, then anything new from the server.
  const ordered = local.filter((x) => out.has(x.id)).map((x) => out.get(x.id)!);
  const seen = new Set(ordered.map((x) => x.id));
  return [...ordered, ...[...out.values()].filter((x) => !seen.has(x.id))];
}

// ---------- Diff to push ----------

export interface SyncOps {
  profile: Omit<ProfileRow, "user_id"> | null;
  upsertRoutines: RoutineRow[];
  deleteRoutines: string[];
  upsertWorkouts: WorkoutRow[];
  deleteWorkouts: string[];
  upsertSets: SetRow[];
  /** Sets removed from workouts that still exist (deleted workouts cascade). */
  deleteSets: { workoutId: string; ids: string[] }[];
}

/** What to write so the server, currently holding `server` (null if empty), ends up holding `next`. */
export function diffAppData(userId: string, server: AppData | null, next: AppData): SyncOps {
  const ops: SyncOps = {
    profile: null,
    upsertRoutines: [],
    deleteRoutines: [],
    upsertWorkouts: [],
    deleteWorkouts: [],
    upsertSets: [],
    deleteSets: [],
  };

  const profileOf = (d: AppData) => ({
    about: d.profile ?? null,
    settings: d.settings,
    active_workout_id: d.activeWorkoutId ?? null,
    data_version: d.version,
  });
  if (!server || !same(profileOf(server), profileOf(next))) ops.profile = profileOf(next);

  const oldRoutines = byId(server?.routines ?? []);
  const oldPos = new Map((server?.routines ?? []).map((r, i) => [r.id, i]));
  next.routines.forEach((r, i) => {
    const was = oldRoutines.get(r.id);
    if (!was || !same(was, r) || oldPos.get(r.id) !== i) ops.upsertRoutines.push(routineToRow(userId, r, i));
  });
  const nextRoutineIds = new Set(next.routines.map((r) => r.id));
  ops.deleteRoutines = [...oldRoutines.keys()].filter((id) => !nextRoutineIds.has(id));

  const oldWorkouts = byId(server?.workouts ?? []);
  for (const w of next.workouts) {
    const was = oldWorkouts.get(w.id);
    const { sets: _s, ...head } = w;
    const wasHead = was ? { ...was, sets: undefined } : undefined;
    if (!was || !same(wasHead, head)) ops.upsertWorkouts.push(workoutToRow(userId, w));
    const oldSets = byId(was?.sets ?? []);
    for (const s of w.sets) {
      const prev = oldSets.get(s.id);
      if (!prev || !same(prev, s)) ops.upsertSets.push(setToRow(userId, w.id, s));
    }
    const keep = new Set(w.sets.map((s) => s.id));
    const gone = [...oldSets.keys()].filter((id) => !keep.has(id));
    if (gone.length) ops.deleteSets.push({ workoutId: w.id, ids: gone });
  }
  const nextWorkoutIds = new Set(next.workouts.map((w) => w.id));
  ops.deleteWorkouts = [...oldWorkouts.keys()].filter((id) => !nextWorkoutIds.has(id));

  return ops;
}

export function isEmptyOps(ops: SyncOps): boolean {
  return (
    !ops.profile &&
    !ops.upsertRoutines.length &&
    !ops.deleteRoutines.length &&
    !ops.upsertWorkouts.length &&
    !ops.deleteWorkouts.length &&
    !ops.upsertSets.length &&
    !ops.deleteSets.length
  );
}
