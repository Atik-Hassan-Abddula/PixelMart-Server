import test from "node:test";
import assert from "node:assert/strict";
import { toAdminPaymentListItemDto } from "./admin-payment.controller.js";

test("toAdminPaymentListItemDto excludes Stripe identifiers and keeps safe fields", () => {
  const dto = toAdminPaymentListItemDto({
    _id: "pay_1",
    orderId: "ord_1",
    buyerId: "usr_1",
    provider: "STRIPE",
    amount: 1299,
    currency: "USD",
    status: "SUCCEEDED",
    stripeCheckoutSessionId: "cs_test_secret_should_not_leak",
    stripePaymentIntentId: "pi_test_secret_should_not_leak",
    verifiedAt: "2026-01-01T00:00:00.000Z",
    paidAt: "2026-01-01T00:00:00.000Z",
    createdAt: "2026-01-01T00:00:00.000Z",
  });

  assert.deepEqual(dto, {
    id: "pay_1",
    orderId: "ord_1",
    buyerId: "usr_1",
    provider: "STRIPE",
    amount: 1299,
    currency: "USD",
    status: "SUCCEEDED",
    verifiedAt: "2026-01-01T00:00:00.000Z",
    paidAt: "2026-01-01T00:00:00.000Z",
    createdAt: "2026-01-01T00:00:00.000Z",
  });
  assert.equal("stripeCheckoutSessionId" in dto, false);
  assert.equal("stripePaymentIntentId" in dto, false);
});
