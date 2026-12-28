import { test } from "node:test";
import assert from "node:assert/strict";
import { loadedWeight, platesFor } from "./plates.ts";
import { DEFAULT_SETTINGS, normalizeSettings } from "./settings.ts";

const SIZES = DEFAULT_SETTINGS.plates;

test("platesFor loads an exact weight with the fewest plates", () => {
  assert.deepEqual(platesFor(100, 20, SIZES), [25, 15]);
  assert.deepEqual(platesFor(52.5, 20, SIZES), [15, 1.25]);
  assert.equal(loadedWeight(20, platesFor(142.5, 20, SIZES)), 142.5);
});

test("platesFor stays under a weight that can't be loaded", () => {
  assert.deepEqual(platesFor(29, 20, SIZES), [2.5, 1.25]);
  assert.equal(loadedWeight(20, [2.5, 1.25]), 27.5);
});

test("platesFor finds combinations that heaviest-first would miss", () => {
  assert.deepEqual(platesFor(60, 20, [15, 10]), [10, 10]);
});

test("platesFor leaves the bar empty at or below its weight, or with nothing to load", () => {
  assert.deepEqual(platesFor(20, 20, SIZES), []);
  assert.deepEqual(platesFor(5, 20, SIZES), []);
  assert.deepEqual(platesFor(Number.NaN, 20, SIZES), []);
  assert.deepEqual(platesFor(60, 20, []), []);
});

test("platesFor copes with small plates, odd bars and absurd targets", () => {
  assert.deepEqual(platesFor(21, 20, [0.5, 0.25]), [0.5]);
  assert.equal(loadedWeight(7.5, platesFor(30, 7.5, SIZES)), 30);
  assert.equal(loadedWeight(20, platesFor(1e9, 20, SIZES)), 1020);
});

test("saved settings keep the bar and plates, and older ones get the defaults", () => {
  assert.equal(normalizeSettings({}).barKg, 20);
  assert.deepEqual(normalizeSettings({}).plates, SIZES);
  const s = normalizeSettings({ barKg: 15, plates: [5, 20, 7, "x", 20] });
  assert.equal(s.barKg, 15);
  assert.deepEqual(s.plates, [20, 5]);
  assert.deepEqual(normalizeSettings({ plates: [] }).plates, []);
});
