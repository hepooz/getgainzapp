import { test } from "node:test";
import assert from "node:assert/strict";
import { EXERCISES, adHocExercise, findExercise, knownExerciseNames, searchExercises } from "./exercises.ts";
import { SEED_ROUTINES } from "./seed.ts";
import { drawDemo } from "./demo-draw.ts";
import { checkExerciseNames, normalizeProposal } from "./coach-normalize.ts";

test("every exercise in the seeded plan is in the library", () => {
  const missing = SEED_ROUTINES.flatMap((r) => r.exercises.map((e) => e.name)).filter((n) => !findExercise(n));
  assert.deepEqual(missing, []);
});

test("library names are unique and every entry has steps, a tip and muscles", () => {
  const names = EXERCISES.map((e) => e.name.toLowerCase());
  assert.equal(new Set(names).size, names.length);
  for (const e of EXERCISES) {
    assert.ok(e.steps.length >= 3, e.name);
    assert.ok(e.tip.length > 0, e.name);
    assert.ok(e.muscles.length > 0, e.name);
  }
});

test("every demo draws finite shapes across a whole rep", () => {
  for (const e of EXERCISES) {
    for (const t of ["start", "end", 0.3, 0.9, 1.7, 2.4] as const) {
      const json = JSON.stringify(drawDemo(e.demo, t));
      assert.ok(!json.includes("null") && !json.includes("NaN"), `${e.name} at ${t}`);
    }
  }
});

test("known names add history names without duplicating library ones", () => {
  const names = knownExerciseNames(["squat (barbell)", "Cossack Squat"]);
  assert.equal(names.filter((n) => n.toLowerCase() === "squat (barbell)").length, 1);
  assert.ok(names.includes("Squat (Barbell)"));
  assert.ok(names.includes("Cossack Squat"));
});

test("search understands shorthand and muscles", () => {
  const all = knownExerciseNames();
  assert.ok(searchExercises(all, "db lat").includes("Lateral Raise (Dumbbell)"));
  assert.ok(searchExercises(all, "rdl").includes("Romanian Deadlift (Barbell)"));
  assert.ok(searchExercises(all, "hamstrings").includes("Lying Leg Curl (Machine)"));
});

test("added exercises take their station and measure from the library", () => {
  assert.equal(adHocExercise("Pull Up", "x").station, "rack");
  assert.equal(adHocExercise("Side Plank", "x").measure, "seconds");
  assert.equal(adHocExercise("Something Old", "x").station, "bench");
});

const plan = (name: string) => ({
  summary: "",
  routines: [{ name: "Day", subtitle: null, exercises: [{ name, station: "rack", sets: 3, repMin: 8, repMax: 12, measure: "reps", superset: null, notes: null }] }],
});

test("coach plans must use known exercise names, matched ignoring case", () => {
  const known = knownExerciseNames();
  const ok = normalizeProposal(plan("squat  (barbell)"), known);
  assert.ok(ok.ok);
  if (ok.ok) assert.equal(ok.proposal.routines[0].exercises[0].name, "Squat (Barbell)");
  const bad = normalizeProposal(plan("Jefferson Curl"), known);
  assert.ok(!bad.ok);
  if (!bad.ok) assert.match(bad.error, /Jefferson Curl/);
  // Without a list, names aren't checked (older callers).
  assert.ok(normalizeProposal(plan("Jefferson Curl")).ok);
  const loose = normalizeProposal(plan("Pull Up"));
  assert.ok(loose.ok && checkExerciseNames(loose.proposal, known).ok);
});
