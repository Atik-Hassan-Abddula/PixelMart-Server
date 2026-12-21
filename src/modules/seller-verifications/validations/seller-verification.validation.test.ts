import test from "node:test";
import assert from "node:assert/strict";
import { createSellerVerificationSchema, rejectSellerVerificationSchema, sellerVerificationListQuerySchema } from "./seller-verification.validation.js";

test("createSellerVerificationSchema accepts valid INDIVIDUAL payload", () => {
  const parsed = createSellerVerificationSchema.parse({
    verificationType: "INDIVIDUAL",
    fullName: "Jane Seller",
    country: "Bangladesh",
  });
  assert.equal(parsed.verificationType, "INDIVIDUAL");
  assert.equal(parsed.fullName, "Jane Seller");
  assert.equal(parsed.country, "Bangladesh");
});

test("createSellerVerificationSchema accepts valid BUSINESS payload", () => {
  const parsed = createSellerVerificationSchema.parse({
    verificationType: "BUSINESS",
    fullName: "Jane Seller",
    businessName: "Pixel Studio",
    country: "BD",
  });
  assert.equal(parsed.businessName, "Pixel Studio");
});

test("createSellerVerificationSchema rejects unknown/protected fields", () => {
  for (const key of ["sellerId", "status", "reviewedBy", "reviewedAt", "rejectionReason"]) {
    const result = createSellerVerificationSchema.safeParse({
      verificationType: "INDIVIDUAL",
      fullName: "Jane Seller",
      country: "BD",
      [key]: "x",
    });
    assert.equal(result.success, false, `${key} should be rejected`);
  }
});

test("createSellerVerificationSchema rejects invalid type and missing required fields", () => {
  assert.equal(
    createSellerVerificationSchema.safeParse({ verificationType: "OTHER", fullName: "A", country: "BD" }).success,
    false
  );
  assert.equal(createSellerVerificationSchema.safeParse({ verificationType: "INDIVIDUAL", country: "BD" }).success, false);
  assert.equal(createSellerVerificationSchema.safeParse({ verificationType: "INDIVIDUAL", fullName: "A" }).success, false);
});

test("sellerVerificationListQuerySchema applies defaults and validates filters", () => {
  const parsed = sellerVerificationListQuerySchema.parse({});
  assert.equal(parsed.page, 1);
  assert.equal(parsed.limit, 20);

  const filtered = sellerVerificationListQuerySchema.parse({
    status: "PENDING",
    sellerId: "507f1f77bcf86cd799439011",
    page: "2",
    limit: "10",
  });
  assert.equal(filtered.page, 2);
  assert.equal(filtered.limit, 10);
  assert.equal(filtered.status, "PENDING");
});


test("rejectSellerVerificationSchema requires reason and rejects protected fields", () => {
  assert.equal(rejectSellerVerificationSchema.safeParse({ reason: "Missing documents" }).success, true);
  assert.equal(rejectSellerVerificationSchema.safeParse({}).success, false);
  assert.equal(rejectSellerVerificationSchema.safeParse({ reason: "" }).success, false);
  assert.equal(rejectSellerVerificationSchema.safeParse({ reason: "ok", status: "APPROVED" }).success, false);
  assert.equal(rejectSellerVerificationSchema.safeParse({ reason: "ok", reviewedBy: "x" }).success, false);
});
