import assert from "node:assert/strict";
import { test } from "node:test";
import { describeRpe, RPE_VALUES } from "./rpe.ts";

test("each keypad RPE reads as reps left", () => {
  assert.deepEqual(RPE_VALUES.map((r) => describeRpe(r)), [
    "4 reps left",
    "3 reps left",
    "2 to 3 reps left",
    "2 reps left",
    "1 to 2 reps left",
    "1 rep left",
    "Maybe 1 rep left",
    "Nothing left",
  ]);
});

test("timed sets never talk about reps", () => {
  for (const r of RPE_VALUES) assert.doesNotMatch(describeRpe(r, true), /rep/);
});
