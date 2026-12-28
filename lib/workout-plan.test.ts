import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeChanges, extractChangesFromText } from "./coach-normalize.ts";
import { EXERCISE_NAMES, adHocExercise } from "./exercises.ts";
import { DEFAULT_SETTINGS } from "./settings.ts";
import type { LoggedSet, PlannedExercise, Workout } from "./types.ts";
import { change, changeRoutine, changeToday, describeChange, sameExercises, similarExercises, stationRuns, todaysExercises } from "./workout-plan.ts";

const SQUAT = "Squat (Barbell)";
const ROW = "Bent Over Row (Barbell)";
const PRESS = "Bench Press (Dumbbell)";
const RAISE = "Lateral Raise (Dumbbell)";
const GOBLET = "Goblet Squat (Dumbbell)";

const ex = (name: string, o: Partial<PlannedExercise> = {}): PlannedExercise => ({ ...adHocExercise(name, name), ...o });
const PLAN = [ex(SQUAT, { sets: 4, repMin: 5, repMax: 8 }), ex(ROW), ex(PRESS, { superset: "A" }), ex(RAISE, { superset: "A" })];
const names = (list: PlannedExercise[]) => list.map((e) => e.name);
const logged = (name: string, n: number): Pick<Workout, "sets"> => ({
  sets: Array.from({ length: n }, (_, i): LoggedSet => ({ id: `${name}${i}`, exercise: name, setOrder: i + 1, weightKg: 50, reps: 8 })),
});
const NONE = { sets: [] };

test("skipping leaves the plan it started from alone and drops a lone superset letter", () => {
  const out = changeToday(PLAN, [change("remove", PRESS)], NONE);
  assert.deepEqual(names(out), [SQUAT, ROW, RAISE]);
  assert.equal(out[2].superset, undefined);
  assert.equal(PLAN.length, 4);
  assert.equal(PLAN[3].superset, "A");
});

test("a swap keeps the sets and reps, and joins its own station's block", () => {
  const out = changeToday(PLAN, [change("replace", SQUAT, { replacement: GOBLET })], NONE);
  assert.deepEqual(names(out), [ROW, GOBLET, PRESS, RAISE]);
  assert.deepEqual([out[1].sets, out[1].repMin, out[1].repMax], [4, 5, 8]);
  assert.equal(stationRuns(out).length, 2);

  const same = changeToday(PLAN, [change("replace", ROW, { replacement: "Deadlift (Barbell)" })], NONE);
  assert.deepEqual(names(same), [SQUAT, "Deadlift (Barbell)", PRESS, RAISE]);
  const timed = changeToday(PLAN, [change("replace", RAISE, { replacement: "Plank" })], NONE).find((e) => e.name === "Plank");
  assert.deepEqual([timed?.measure, timed?.repMin], ["seconds", 30]);
});

test("sets already logged stay, and the replacement gets the rest", () => {
  const swapped = changeToday(PLAN, [change("replace", SQUAT, { replacement: "Deadlift (Barbell)" })], logged(SQUAT, 1));
  assert.deepEqual(swapped.slice(0, 2).map((e) => [e.name, e.sets]), [[SQUAT, 1], ["Deadlift (Barbell)", 3]]);
  const skipped = changeToday(PLAN, [change("remove", SQUAT)], logged(SQUAT, 2));
  assert.deepEqual([skipped[0].name, skipped[0].sets], [SQUAT, 2]);
});

test("moving works across stations for today, but a routine stays rack first", () => {
  const moves = [change("move", RAISE, { position: 1 })];
  const today = changeToday(PLAN, moves, NONE);
  assert.deepEqual(names(today), [RAISE, SQUAT, ROW, PRESS]);
  assert.deepEqual(stationRuns(today).map((r) => r.station), ["bench", "rack", "bench"]);
  assert.deepEqual(names(changeRoutine(PLAN, moves, today)), [SQUAT, ROW, RAISE, PRESS]);

  const last = changeToday(PLAN, [change("move", SQUAT)], NONE);
  assert.equal(last.at(-1)?.name, SQUAT);
});

test("a routine change follows today's order even when today's list differs", () => {
  // Row was skipped earlier today; it must stay in the routine.
  const before = changeToday(PLAN, [change("remove", ROW)], NONE);
  const moves = [change("move", RAISE, { position: 2 })];
  const today = changeToday(before, moves, NONE);
  assert.deepEqual(names(changeRoutine(PLAN, moves, today)), [SQUAT, ROW, RAISE, PRESS]);
  const full = changeRoutine(PLAN, [change("replace", SQUAT, { replacement: "Deadlift (Barbell)" })], today);
  assert.equal(full[0].sets, 4);
});

test("changes that don't fit are ignored", () => {
  assert.ok(sameExercises(PLAN, changeToday(PLAN, [change("remove", "Plank"), change("replace", SQUAT, { replacement: ROW }), change("add", ROW)], NONE)));
});

test("today's list includes anything logged that isn't planned", () => {
  const w = { ...logged(GOBLET, 1), id: "w", name: "", startedAt: "", source: "app" as const };
  const routine = { id: "r", name: "", origin: "custom" as const, createdAt: "", exercises: PLAN };
  assert.deepEqual(names(todaysExercises(w, routine, null)), [SQUAT, ROW, PRESS, RAISE, GOBLET]);
  assert.deepEqual(names(todaysExercises(w, undefined, null)), [GOBLET]);
});

test("similar exercises share the main muscle and leave out today's", () => {
  const opts = { names: EXERCISE_NAMES, exclude: names(PLAN), logged: new Set<string>(), settings: DEFAULT_SETTINGS };
  const out = similarExercises(PRESS, opts);
  assert.ok(out.length > 1);
  assert.equal(out.includes(PRESS), false);
  assert.match(out[0], /Bench Press/);
  assert.deepEqual(similarExercises("Something unknown", opts), []);
});

test("normalizeChanges tidies slips from smaller models", () => {
  const r = normalizeChanges(
    '```json\n{"changes":[{"action":"Swap","exercise":"squat","with":"goblet squat (dumbbell)"},{"action":"move","exercise":"Lateral Raise","position":"1"}],"scope":"Today only"}\n```',
    names(PLAN),
    EXERCISE_NAMES,
  );
  assert.ok(r.ok, r.ok ? "" : r.error);
  assert.equal(r.changes.scope, "today");
  assert.deepEqual(r.changes.changes, [change("replace", SQUAT, { replacement: GOBLET }), change("move", RAISE, { position: 1 })]);
  assert.equal(describeChange(r.changes.changes[1]), `Do ${RAISE} first`);
});

test("normalizeChanges refuses changes that don't fit the workout", () => {
  const bad = (c: object) => normalizeChanges({ changes: [c] }, names(PLAN), EXERCISE_NAMES).ok;
  assert.equal(bad({ action: "remove", exercise: "Plank" }), false);
  assert.equal(bad({ action: "replace", exercise: SQUAT, replacement: "Moon Squat" }), false);
  assert.equal(bad({ action: "replace", exercise: SQUAT, replacement: ROW }), false);
  assert.equal(bad({ action: "adjust", exercise: SQUAT }), false);
  assert.equal(bad({ action: "adjust", exercise: SQUAT, sets: 2 }), true);
});

test("extractChangesFromText reads changes written in the message", () => {
  const found = extractChangesFromText('Skip it. {"changes":[{"action":"remove","exercise":"Squat (Barbell)"}],"scope":"today"}', names(PLAN), EXERCISE_NAMES);
  assert.equal(found?.text, "Skip it.");
  assert.equal(found?.changes.changes[0].action, "remove");
  assert.equal(extractChangesFromText("Rest two minutes.", names(PLAN), EXERCISE_NAMES), null);
});
