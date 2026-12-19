import test from "node:test";
import assert from "node:assert/strict";
import { validateStripeSecretKey } from "../src/config/stripe.ts";

const skTest = ["sk", "test", "example"].join("_");
const rkTest = ["rk", "test", "example"].join("_");
const skLive = ["sk", "live", "example"].join("_");
const rkLive = ["rk", "live", "example"].join("_");

test("accepts Stripe standard test secret keys", () => {
  assert.equal(validateStripeSecretKey(skTest), skTest);
});

test("accepts Stripe restricted test secret keys", () => {
  assert.equal(validateStripeSecretKey(rkTest), rkTest);
});

test("trims accepted keys without logging values", () => {
  assert.equal(validateStripeSecretKey(`  ${skTest}  `), skTest);
});

test("rejects live secret keys", () => {
  assert.throws(() => validateStripeSecretKey(skLive), (err: any) => err?.statusCode === 503);
});

test("rejects restricted live keys", () => {
  assert.throws(() => validateStripeSecretKey(rkLive), (err: any) => err?.statusCode === 503);
});

test("rejects empty keys", () => {
  assert.throws(() => validateStripeSecretKey(""), (err: any) => err?.statusCode === 503);
  assert.throws(() => validateStripeSecretKey("   "), (err: any) => err?.statusCode === 503);
});

test("rejects unsupported key formats", () => {
  for (const value of ["pk_test_example", "whsec_example", "rk_prod_example", "sk_fake_example", "test"]) {
    assert.throws(() => validateStripeSecretKey(value), (err: any) => err?.statusCode === 503);
  }
});
