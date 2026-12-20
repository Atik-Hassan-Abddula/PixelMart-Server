import test from "node:test";
import assert from "node:assert/strict";
import { computeSellerFinancials, mapSellerItems } from "./seller-order.service.js";

test("mapSellerItems returns only authenticated seller items", () => {
  const order = {
    _id: "o1",
    buyerId: "b1",
    paymentStatus: "PAID",
    items: [
      { productId: "p1", productNameSnapshot: "Mine", sellerId: "s1", quantity: 2, lineTotal: 20, unitPrice: 10, effectivePrice: 10, discountPrice: null },
      { productId: "p2", productNameSnapshot: "Other", sellerId: "s2", quantity: 1, lineTotal: 50, unitPrice: 50, effectivePrice: 50, discountPrice: null },
    ],
  };
  const items = mapSellerItems(order as any, "s1");
  assert.equal(items.length, 1);
  const first = items[0]!;
  assert.equal(first.productNameSnapshot, "Mine");
  assert.equal(first.lineTotal, 20);
  assert.equal(first.sellerNetEarnings, 18); // 90%
  assert.equal(first.platformCommission, 2);
  assert.equal(first.earningsRealized, true);
});

test("computeSellerFinancials excludes non-PAID orders from realized earnings", () => {
  const pending = computeSellerFinancials([{ lineTotal: 100 }], "PENDING_PAYMENT");
  assert.deepEqual(pending, { grossSales: 100, platformCommission: 0, netEarnings: 0, isRealized: false });
  const refunded = computeSellerFinancials([{ lineTotal: 100 }], "REFUNDED");
  assert.deepEqual(refunded, { grossSales: 100, platformCommission: 0, netEarnings: 0, isRealized: false });
});

test("computeSellerFinancials realizes PAID earnings with 10/90 split", () => {
  const paid = computeSellerFinancials([{ lineTotal: 30 }, { lineTotal: 20 }], "PAID");
  assert.deepEqual(paid, { grossSales: 50, platformCommission: 5, netEarnings: 45, isRealized: true });
});
