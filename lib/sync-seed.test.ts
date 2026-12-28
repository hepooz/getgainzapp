import { test } from "node:test";
import assert from "node:assert/strict";
import { withoutOwnerPlan } from "./sync-seed.ts";
import { SEED_ROUTINES } from "./seed.ts";
import type { AppData, Routine } from "./types.ts";

const mine: Routine = { id: "r1", name: "Push", origin: "coach", createdAt: "2026-12-20T00:00:00.000Z", exercises: [] };
const base = (routines: Routine[]): AppData => ({
  version: 2,
  settings: {} as AppData["settings"],
  routines,
  workouts: [{ id: "w1", name: "Monday", routineId: "plan-monday", startedAt: "2026-12-19T09:00:00.000Z", sets: [], source: "app" }],
});

test("the owner's plan routines are stripped, the user's own are kept", () => {
  const out = withoutOwnerPlan(base([...SEED_ROUTINES, mine]));
  assert.deepEqual(out.routines.map((r) => r.id), ["r1"]);
  assert.equal(out.workouts.length, 1, "logged workouts stay");
});

test("edited copies of the plan are stripped too", () => {
  const edited = { ...SEED_ROUTINES[0], name: "Monday (heavy)" };
  assert.deepEqual(withoutOwnerPlan(base([edited])).routines, []);
});

test("data without plan routines is returned unchanged", () => {
  const d = base([mine]);
  assert.equal(withoutOwnerPlan(d), d);
});
