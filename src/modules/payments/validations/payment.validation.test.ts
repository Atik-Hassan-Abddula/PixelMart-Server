import test from "node:test";
import assert from "node:assert/strict";
import { createCheckoutSchema } from "./payment.validation.js";
import { createOrderSchema } from "../../orders/validations/order.validation.js";

const validId = "507f1f77bcf86cd799439011";
const validId2 = "507f1f77bcf86cd799439012";

test("createCheckoutSchema accepts quantity 1-4 for a product", () => {
  for (const quantity of [1, 2, 3, 4]) {
    const parsed = createCheckoutSchema.parse({
      items: [{ productId: validId, quantity }],
    });
    assert.equal(parsed.items[0]?.quantity, quantity);
  }
});

test("createCheckoutSchema defaults quantity to 1 when omitted", () => {
  const parsed = createCheckoutSchema.parse({ items: [{ productId: validId }] });
  assert.equal(parsed.items[0]?.quantity, 1);
});

test("createCheckoutSchema rejects quantity 0, negative, decimal, and above 4", () => {
  for (const quantity of [0, -1, 1.5, 5]) {
    const result = createCheckoutSchema.safeParse({ items: [{ productId: validId, quantity }] });
    assert.equal(result.success, false, `quantity ${quantity} should fail`);
  }
});

test("createCheckoutSchema rejects duplicate product IDs", () => {
  const result = createCheckoutSchema.safeParse({
    items: [
      { productId: validId, quantity: 1 },
      { productId: validId.toUpperCase(), quantity: 2 },
    ],
  });
  assert.equal(result.success, false);
});

test("createCheckoutSchema allows different products with quantities", () => {
  const parsed = createCheckoutSchema.parse({
    items: [
      { productId: validId, quantity: 2 },
      { productId: validId2, quantity: 4 },
    ],
  });
  assert.equal(parsed.items.length, 2);
  assert.equal(parsed.items[1]?.quantity, 4);
});

test("createOrderSchema accepts quantity 1-4 and rejects invalid quantities", () => {
  for (const quantity of [1, 4]) {
    const parsed = createOrderSchema.parse({ items: [{ productId: validId, quantity }] });
    assert.equal(parsed.items[0]?.quantity, quantity);
  }
  for (const quantity of [0, 1.2, 5]) {
    const result = createOrderSchema.safeParse({ items: [{ productId: validId, quantity }] });
    assert.equal(result.success, false, `quantity ${quantity} should fail`);
  }
});
