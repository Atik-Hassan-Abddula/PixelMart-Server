import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeDiagnosticText } from "./global-error.js";

test("sanitizeDiagnosticText redacts mongodb connection strings and credential-like values", () => {
  const input = "MongoServerSelectionError: connect mongodb+srv://user:secretpass@cluster0.example.mongodb.net/pixelmart?retryWrites=true failed; authorization: Bearer abc";
  const out = sanitizeDiagnosticText(input);
  assert.equal(out.includes("secretpass"), false);
  assert.equal(out.includes("user:"), false);
  assert.equal(out.includes("mongodb+srv://"), false);
  assert.match(out, /\[REDACTED_MONGODB_URI\]/);
  assert.match(out, /authorization=\[REDACTED\]/i);
});
