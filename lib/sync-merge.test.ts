import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canon,
  diffAppData,
  isEmptyOps,
  mergeAppData,
  remoteToAppData,
  routineToRow,
  setToRow,
  workoutToRow,
  type RemoteData,
} from "./sync-merge.ts";
import { DEFAULT_SETTINGS } from "./settings.ts";
import { SEED_ROUTINES } from "./seed.ts";
import type { AppData, Workout } from "./types.ts";

const U = "00000000-0000-0000-0000-000000000001";

const workout = (id: string, reps = 8): Workout => ({
  id,
  name: "Monday",
  routineId: "plan-monday",
  startedAt: "2026-12-14T08:00:00.000Z",
  finishedAt: "2026-12-14T09:00:00.000Z",
  source: "app",
  sets: [
    { id: `${id}-s1`, exercise: "Squat (Barbell)", setOrder: 1, weightKg: 100, reps, rpe: 8 },
    { id: `${id}-s2`, exercise: "Squat (Barbell)", setOrder: 2, weightKg: 60, reps: 5, isWarmup: true },
  ],
});

const data = (over: Partial<AppData> = {}): AppData => ({
  version: 2,
  settings: DEFAULT_SETTINGS,
  routines: SEED_ROUTINES,
  workouts: [],
  ...over,
});

/** Simulates the server: rows written by toRow, read back with Postgres-style timestamps. */
function serverRoundTrip(d: AppData): AppData {
  const pg = (s: string) => s.replace(".000Z", "+00:00");
  const remote: RemoteData = {
    profile: {
      user_id: U,
      about: d.profile ?? null,
      settings: d.settings,
      active_workout_id: d.activeWorkoutId ?? null,
      data_version: 2,
    },
    routines: d.routines.map((r, i) => ({ ...routineToRow(U, r, i), created_at: pg(r.createdAt) })),
    workouts: d.workouts.map((w) => ({
      ...workoutToRow(U, w),
      started_at: pg(w.startedAt),
      finished_at: w.finishedAt ? pg(w.finishedAt) : null,
    })),
    sets: d.workouts.flatMap((w) => w.sets.map((s) => setToRow(U, w.id, s))).reverse(),
  };
  return remoteToAppData(remote)!;
}

test("data survives a round trip through the database rows unchanged", () => {
  const d = data({ workouts: [workout("w1")], profile: "Home gym", activeWorkoutId: "w1" });
  assert.equal(canon(serverRoundTrip(d)), canon(d));
  assert.ok(isEmptyOps(diffAppData(U, serverRoundTrip(d), d)));
});

test("an empty server means nothing to merge and everything to push", () => {
  assert.equal(remoteToAppData({ profile: null, routines: [], workouts: [], sets: [] }), null);
  const local = data({ workouts: [workout("w1")] });
  assert.equal(mergeAppData(local, null, null), local);
  const ops = diffAppData(U, null, local);
  assert.ok(ops.profile);
  assert.equal(ops.upsertRoutines.length, SEED_ROUTINES.length);
  assert.equal(ops.upsertWorkouts.length, 1);
  assert.equal(ops.upsertSets.length, 2);
});

test("first sync on a new device keeps the server's versions and adds local-only workouts", () => {
  const edited = { ...SEED_ROUTINES[0], name: "Monday (heavy)" };
  const remote = data({ routines: [edited, ...SEED_ROUTINES.slice(1)], workouts: [workout("w1")], profile: "Server" });
  const local = data({ workouts: [workout("w2")] });
  const merged = mergeAppData(local, null, remote);
  assert.equal(merged.routines[0].name, "Monday (heavy)");
  assert.equal(merged.profile, "Server");
  assert.deepEqual(merged.workouts.map((w) => w.id).sort(), ["w1", "w2"]);
});

test("local edits and deletes since the last sync win; other devices' changes arrive", () => {
  const base = data({ workouts: [workout("w1"), workout("w2")], profile: "Base" });
  // This device edited w1's reps and deleted w2.
  const local = data({ workouts: [workout("w1", 10)], profile: "Base" });
  // Another device added w3 and changed the profile.
  const remote = data({ workouts: [workout("w1"), workout("w2"), workout("w3")], profile: "Other device" });
  const merged = mergeAppData(local, base, remote);
  assert.deepEqual(merged.workouts.map((w) => w.id), ["w1", "w3"]);
  assert.equal(merged.workouts[0].sets[0].reps, 10);
  assert.equal(merged.profile, "Other device");
});

test("a delete on another device removes the item here when it wasn't touched locally", () => {
  const base = data({ workouts: [workout("w1"), workout("w2")] });
  const remote = data({ workouts: [workout("w1")] });
  const merged = mergeAppData(base, base, remote);
  assert.deepEqual(merged.workouts.map((w) => w.id), ["w1"]);
});

test("diff writes only what changed, including removed sets", () => {
  const server = data({ workouts: [workout("w1"), workout("w2")] });
  const w1 = workout("w1");
  const next = data({
    workouts: [{ ...w1, sets: [{ ...w1.sets[0], reps: 12 }] }],
    routines: SEED_ROUTINES.slice(1),
  });
  const ops = diffAppData(U, server, next);
  assert.equal(ops.profile, null);
  assert.deepEqual(ops.upsertWorkouts, []);
  assert.deepEqual(ops.upsertSets.map((s) => [s.id, s.reps]), [["w1-s1", 12]]);
  assert.deepEqual(ops.deleteSets, [{ workoutId: "w1", ids: ["w1-s2"] }]);
  assert.deepEqual(ops.deleteWorkouts, ["w2"]);
  assert.deepEqual(ops.deleteRoutines, [SEED_ROUTINES[0].id]);
  // Removing the first routine shifts the rest up, so their positions are rewritten.
  assert.deepEqual(ops.upsertRoutines.map((r) => r.position), SEED_ROUTINES.slice(1).map((_, i) => i));
});
