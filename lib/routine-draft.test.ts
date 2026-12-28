import { test } from "node:test";
import assert from "node:assert/strict";
import { coachAsk, fromDraft, toDraft, type DraftExercise } from "./routine-draft.ts";
import type { PlannedExercise } from "./types.ts";

const planned: PlannedExercise = { id: "e1", name: "Squat (Barbell)", station: "rack", sets: 4, repMin: 5, repMax: 8, measure: "reps", targetRpe: 8 };

test("toDraft and fromDraft round-trip a planned exercise", () => {
  assert.deepEqual(fromDraft(toDraft(planned)), { ...planned, superset: undefined, notes: undefined });
});

test("fromDraft clamps numbers and reads a blank top as max", () => {
  const d: DraftExercise = { ...toDraft(planned), sets: "99", repMin: "12", repMax: "6", targetRpe: "11" };
  const e = fromDraft(d);
  assert.equal(e.sets, 20);
  assert.equal(e.repMin, 12);
  assert.equal(e.repMax, 12, "top of the range never sits below the bottom");
  assert.equal(e.targetRpe, undefined, "out-of-range RPE falls back to the default");
  assert.equal(fromDraft({ ...d, repMax: "" }).repMax, null);
  assert.equal(fromDraft({ ...d, sets: "" }).sets, 3);
});

test("coachAsk lists the user's picks", () => {
  const base = { id: "r", name: "Legs", origin: "custom" as const, createdAt: "" };
  assert.match(coachAsk({ ...base, exercises: [planned] }), /"Legs".*Squat \(Barbell\) 4 x 5-8/);
  assert.match(coachAsk({ ...base, subtitle: "Monday", exercises: [] }), /build my routine "Legs" \(Monday\)/);
});
