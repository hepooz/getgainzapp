import { test } from "node:test";
import assert from "node:assert/strict";
import { safeNext } from "./safe-next.ts";

test("safeNext keeps same-site paths", () => {
  assert.equal(safeNext("/progress"), "/progress");
  assert.equal(safeNext("/workout/abc?x=1"), "/workout/abc?x=1");
});

test("safeNext refuses other sites and junk", () => {
  for (const bad of [null, undefined, "", "https://evil.example", "//evil.example", "/\\evil.example", "progress"]) {
    assert.equal(safeNext(bad), "/");
  }
});
