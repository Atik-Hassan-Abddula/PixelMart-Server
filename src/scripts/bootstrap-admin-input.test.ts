import test from "node:test";
import assert from "node:assert/strict";
import { isExactMatch, isInteractiveTty, normalizeInput } from "./bootstrap-admin-input.js";

test("normalizeInput trims whitespace and trailing line endings", () => {
  assert.equal(normalizeInput("pixelmart\r\n"), "pixelmart");
  assert.equal(normalizeInput("  pixelmart  \n"), "pixelmart");
  assert.equal(normalizeInput("CREATE FIRST ADMIN\r"), "CREATE FIRST ADMIN");
});

test("isExactMatch accepts only the exact expected confirmation", () => {
  assert.equal(isExactMatch("pixelmart", "pixelmart"), true);
  assert.equal(isExactMatch("pixelmart\n", "pixelmart"), true);
  assert.equal(isExactMatch("", "pixelmart"), false);
  assert.equal(isExactMatch("Pixelmart", "pixelmart"), false);
  assert.equal(isExactMatch("pixelmart ", "pixelmart"), true); // trimmed input; still requires same content
  assert.equal(isExactMatch("pixelmart_test", "pixelmart"), false);
});

test("isExactMatch does not accept empty confirmation", () => {
  assert.equal(isExactMatch("", "CREATE FIRST ADMIN"), false);
  assert.equal(isExactMatch("   \r\n", "CREATE FIRST ADMIN"), false);
});

test("isInteractiveTty detects non-interactive streams", () => {
  assert.equal(isInteractiveTty(undefined), false);
  assert.equal(isInteractiveTty(null), false);
  assert.equal(isInteractiveTty({ isTTY: false }), false);
  assert.equal(isInteractiveTty({ isTTY: true }), true);
});
