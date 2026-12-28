import { test } from "node:test";
import assert from "node:assert/strict";
import { isPublicPath } from "./public-paths.ts";

test("only sign-in pages and the app manifest are public", () => {
  for (const p of ["/login", "/auth/callback", "/manifest.webmanifest"]) assert.equal(isPublicPath(p), true, p);
  for (const p of ["/", "/progress", "/coach", "/api/coach", "/workout/abc", "/admin", "/loginx"])
    assert.equal(isPublicPath(p), false, p);
});
