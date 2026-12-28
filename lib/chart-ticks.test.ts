import { test } from "node:test";
import assert from "node:assert/strict";
import { niceTicks } from "./chart-ticks.ts";

const covers = (min: number, max: number) => {
  const t = niceTicks(min, max);
  assert.ok(t[0] <= min, `${t} starts above ${min}`);
  assert.ok(t[t.length - 1] >= max, `${t} ends below ${max}`);
};

test("niceTicks reaches above the highest value (cut-off chart case)", () => {
  assert.deepEqual(niceTicks(62, 83.1), [60, 70, 80, 90]);
});

test("niceTicks keeps an exact top value without an extra empty step", () => {
  assert.deepEqual(niceTicks(60, 80), [60, 65, 70, 75, 80]);
});

test("niceTicks always spans the data", () => {
  for (const [a, b] of [[62, 83.1], [0.3, 1.7], [100, 101], [40, 40], [1200, 5350], [12.5, 147.9], [7, 9.99]]) covers(a, b);
  for (let i = 0; i < 500; i++) {
    const a = Math.random() * 300;
    covers(a, a + Math.random() * 200);
  }
});
