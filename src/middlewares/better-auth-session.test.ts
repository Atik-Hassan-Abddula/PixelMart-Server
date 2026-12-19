import test from "node:test";
import assert from "node:assert/strict";
import { getBlockedAccountResponse } from "./active-user.js";

test("getBlockedAccountResponse allows ACTIVE users", () => {
  assert.equal(getBlockedAccountResponse("ACTIVE"), null);
});

test("getBlockedAccountResponse blocks BLOCKED users", () => {
  assert.deepEqual(getBlockedAccountResponse("BLOCKED"), {
    statusCode: 403,
    message: "Your account is blocked.",
  });
});

test("getBlockedAccountResponse blocks unknown/non-active statuses", () => {
  assert.deepEqual(getBlockedAccountResponse("SUSPENDED"), {
    statusCode: 403,
    message: "Your account is blocked.",
  });
  assert.deepEqual(getBlockedAccountResponse(undefined), {
    statusCode: 403,
    message: "Your account is blocked.",
  });
});
