import test from "node:test";
import assert from "node:assert/strict";
import { parseSellerOrderListQuery } from "./seller-order.validation.js";

test("parseSellerOrderListQuery accepts search and trims it", () => {
  const result = parseSellerOrderListQuery({ page: "1", limit: "10", search: "  buyer@example.com  " });
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.search, "buyer@example.com");
    assert.equal(result.data.page, 1);
    assert.equal(result.data.limit, 10);
  }
});

test("parseSellerOrderListQuery accepts order-id-like search", () => {
  const id = "507f1f77bcf86cd799439011";
  const result = parseSellerOrderListQuery({ search: id });
  assert.equal(result.success, true);
  if (result.success) assert.equal(result.data.search, id);
});

test("parseSellerOrderListQuery rejects overly long search", () => {
  const result = parseSellerOrderListQuery({ search: "a".repeat(101) });
  assert.equal(result.success, false);
  if (!result.success) assert.ok(result.errors.some((e) => e.includes("100")));
});

test("parseSellerOrderListQuery rejects invalid paymentStatus", () => {
  const result = parseSellerOrderListQuery({ paymentStatus: "HOLDING" });
  assert.equal(result.success, false);
});

test("parseSellerOrderListQuery rejects invalid date range", () => {
  const result = parseSellerOrderListQuery({ from: "2026-02-10", to: "2026-02-01" });
  assert.equal(result.success, false);
});
