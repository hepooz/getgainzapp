import { test } from "node:test";
import assert from "node:assert/strict";
import { formatInviteCode } from "./invite-format.ts";

test("invite codes show in groups of four", () => {
  assert.equal(formatInviteCode("3F9A0C21B7E4"), "3F9A-0C21-B7E4");
  assert.equal(formatInviteCode("ABCDEF"), "ABCD-EF");
  assert.equal(formatInviteCode(""), "");
});
