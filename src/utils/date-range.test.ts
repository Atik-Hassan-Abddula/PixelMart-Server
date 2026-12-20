import test from "node:test";
import assert from "node:assert/strict";
import { parseDateRange } from "./date-range.js";

test("parseDateRange accepts valid ISO dates and date-only boundaries", () => {
  const result = parseDateRange("2026-03-01", "2026-03-10");
  assert.equal("error" in result, false);
  if ("error" in result) return;
  assert.equal(result.from?.toISOString(), "2026-03-01T00:00:00.000Z");
  assert.equal(result.to?.toISOString(), "2026-03-10T23:59:59.999Z");
});

test("parseDateRange rejects invalid dates and inverted ranges", () => {
  const invalid = parseDateRange("not-a-date", undefined);
  assert.equal("error" in invalid, true);

  const inverted = parseDateRange("2026-03-10", "2026-03-01");
  assert.equal("error" in inverted, true);
});

test("parseDateRange rejects excessive range", () => {
  const result = parseDateRange("2026-01-01", "2027-12-31", 30);
  assert.equal("error" in result, true);
});
