import { test } from "node:test";
import assert from "node:assert/strict";
import { importKey, parseCsv, parseWorkoutCsv, toWorkoutCsv } from "./workout-csv.ts";
import { progressFor } from "./progress.ts";
import { estimate1rm } from "./insights.ts";
import { migrate } from "./settings.ts";

const SAMPLE = `Date,Workout Name,Exercise Name,Superset ID,Set Order,Set Type,Weight,Weight Unit,Reps,Seconds,Distance,Distance Unit,RPE,Notes,Workout Duration,Workout Notes
2026-12-12 11:28:34,Friday,Romanian Deadlift (Barbell),,1,Normal,55,kg,10,,,,8.5,,4562,
2026-12-12 11:28:34,Friday,Romanian Deadlift (Barbell),,2,Normal,55,kg,8,,,,9,,4562,
2026-12-12 11:28:34,Friday,Pull Up,,1,Normal,0,kg,13,,,,9.5,"Rack position 11, high",4562,
2026-12-07 19:08:37,Monday,Romanian Deadlift (Barbell),,1,Normal,50,kg,10,,,,8,,4808,
`;

test("parseCsv handles quoted commas and escaped quotes", () => {
  assert.deepEqual(parseCsv('a,"b, c","d ""e"""\r\n1,2,3'), [
    ["a", "b, c", 'd "e"'],
    ["1", "2", "3"],
  ]);
});

test("parseWorkoutCsv groups rows into workouts", () => {
  const ws = parseWorkoutCsv(SAMPLE);
  assert.equal(ws.length, 2);
  assert.equal(ws[0].name, "Monday");
  const fri = ws[1];
  assert.equal(fri.sets.length, 3);
  assert.equal(fri.sets[2].notes, "Rack position 11, high");
  assert.equal(fri.sets[0].rpe, 8.5);
  assert.ok(fri.finishedAt);
});

test("parseWorkoutCsv ids are stable across imports", () => {
  assert.deepEqual(
    parseWorkoutCsv(SAMPLE).map((w) => w.id),
    parseWorkoutCsv(SAMPLE).map((w) => w.id),
  );
});

test("parseWorkoutCsv rejects other files", () => {
  assert.throws(() => parseWorkoutCsv("foo,bar\n1,2\n"), /doesn't look like a workout CSV/);
});

test("export round-trips through import", () => {
  const ws = parseWorkoutCsv(SAMPLE);
  const again = parseWorkoutCsv(toWorkoutCsv(ws));
  assert.equal(again.length, 2);
  assert.equal(again[1].sets[2].notes, "Rack position 11, high");
  assert.equal(again[1].sets[1].reps, 8);
});

test("progressFor picks the best set per workout", () => {
  const { metric, points } = progressFor(parseWorkoutCsv(SAMPLE), "Romanian Deadlift (Barbell)");
  assert.equal(metric, "e1rm");
  assert.equal(points.length, 2);
  // 55 kg x 10 at RPE 8.5 beats 55 kg x 8 at RPE 9.
  assert.equal(points[1].value, Math.round(estimate1rm(55, 10, 8.5) * 10) / 10);
});

test("bodyweight lifts track reps", () => {
  const { metric, points } = progressFor(parseWorkoutCsv(SAMPLE), "Pull Up");
  assert.equal(metric, "reps");
  assert.equal(points[0].value, 13);
});

test("importKey matches the same workout imported under an older id prefix", () => {
  const [w] = parseWorkoutCsv(SAMPLE);
  assert.equal(importKey(w.id), "2026-12-07 19:08:37|Monday");
  assert.equal(importKey(w.id.replace(/^import:/, "old:")), importKey(w.id));
  assert.equal(importKey("w-abc"), "w-abc");
});

test("saved workouts with an older import label are read as imports", () => {
  const ws = parseWorkoutCsv(SAMPLE).map((w) => ({ ...w, source: "old" }));
  const saved = { version: 2, routines: [], workouts: ws };
  const out = migrate(saved, () => assert.fail("should not fall back"));
  assert.deepEqual(out.workouts.map((w) => w.source), ["import", "import"]);
});
