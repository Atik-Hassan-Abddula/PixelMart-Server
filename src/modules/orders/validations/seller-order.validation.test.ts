import test from "node:test";
import assert from "node:assert/strict";
import { parseSellerAnalyticsQuery, parseSellerOrderListQuery } from "./seller-order.validation.js";

test("parseSellerOrderListQuery defaults page/limit", () => {
  const result = parseSellerOrderListQuery({});
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.page, 1);
    assert.equal(result.data.limit, 10);
  }
});

test("parseSellerOrderListQuery accepts valid filters", () => {
  const result = parseSellerOrderListQuery({ page: "2", limit: "25", paymentStatus: "PAID", from: "2026-01-01T00:00:00.000Z", to: "2026-02-01T00:00:00.000Z" });
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.page, 2);
    assert.equal(result.data.limit, 25);
    assert.equal(result.data.paymentStatus, "PAID");
    assert.ok(result.data.from instanceof Date);
    assert.ok(result.data.to instanceof Date);
  }
});

test("parseSellerOrderListQuery rejects invalid values", () => {
  const bad = parseSellerOrderListQuery({ page: "0", limit: "999", paymentStatus: "NOPE", from: "bad", to: "also-bad" });
  assert.equal(bad.success, false);
  if (!bad.success) {
    assert.ok(bad.errors.length >= 4);
  }
});

test("parseSellerOrderListQuery rejects inverted date range", () => {
  const bad = parseSellerOrderListQuery({ from: "2026-02-01", to: "2026-01-01" });
  assert.equal(bad.success, false);
});

test("parseSellerAnalyticsQuery defaults months and validates range", () => {
  const ok = parseSellerAnalyticsQuery({});
  assert.equal(ok.success, true);
  if (ok.success) assert.equal(ok.data.months, 12);

  const bad = parseSellerAnalyticsQuery({ months: "0" });
  assert.equal(bad.success, false);
});
