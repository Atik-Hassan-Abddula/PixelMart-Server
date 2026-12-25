import test from "node:test";
import assert from "node:assert/strict";
import { sellerVerificationRepository } from "../repositories/seller-verification.repository.js";
import { userRepository } from "../../users/repositories/user.repository.js";
import { notificationRepository } from "../../notifications/repositories/notification.repository.js";
import {
  getMySellerVerification,
  submitSellerVerification,
} from "./seller-verification.service.js";

const sellerId = "507f1f77bcf86cd799439011";

function makeRecord(overrides: Record<string, unknown> = {}) {
  return {
    _id: { toString: () => "507f1f77bcf86cd799439099" },
    sellerId: { toString: () => sellerId },
    status: "PENDING",
    verificationType: "INDIVIDUAL",
    fullName: "Jane Seller",
    businessName: null,
    country: "BD",
    reviewedBy: null,
    reviewedAt: null,
    rejectionReason: null,
    submittedAt: new Date("2026-01-01T00:00:00.000Z"),
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

test("submitSellerVerification creates a PENDING request when no previous request exists", async () => {
  const originalFind = sellerVerificationRepository.findLatestBySellerId;
  const originalCreate = sellerVerificationRepository.create;
  const originalFindAdmins = userRepository.findAdminIds;
  const originalCreateNotifications = notificationRepository.createManyIgnoreDuplicates;
  try {
    sellerVerificationRepository.findLatestBySellerId = (async () => null) as any;
    sellerVerificationRepository.create = (async (data: any) => makeRecord({ ...data, status: "PENDING" })) as any;
    userRepository.findAdminIds = (async () => []) as any;
    notificationRepository.createManyIgnoreDuplicates = (async () => ({ createdCount: 1 })) as any;

    const result = await submitSellerVerification(sellerId, {
      verificationType: "INDIVIDUAL",
      fullName: "Jane Seller",
      country: "BD",
    });
    assert.equal(result.status, "PENDING");
    assert.equal(result.fullName, "Jane Seller");
  } finally {
    sellerVerificationRepository.findLatestBySellerId = originalFind;
    sellerVerificationRepository.create = originalCreate;
    userRepository.findAdminIds = originalFindAdmins;
    notificationRepository.createManyIgnoreDuplicates = originalCreateNotifications;
  }
});

test("submitSellerVerification rejects when a PENDING request exists", async () => {
  const originalFind = sellerVerificationRepository.findLatestBySellerId;
  try {
    sellerVerificationRepository.findLatestBySellerId = (async () => makeRecord({ status: "PENDING" })) as any;
    await assert.rejects(
      () => submitSellerVerification(sellerId, { verificationType: "INDIVIDUAL", fullName: "Jane Seller", country: "BD" }),
      (err: any) => err?.statusCode === 409
    );
  } finally {
    sellerVerificationRepository.findLatestBySellerId = originalFind;
  }
});

test("submitSellerVerification rejects when latest request is APPROVED", async () => {
  const originalFind = sellerVerificationRepository.findLatestBySellerId;
  try {
    sellerVerificationRepository.findLatestBySellerId = (async () => makeRecord({ status: "APPROVED" })) as any;
    await assert.rejects(
      () => submitSellerVerification(sellerId, { verificationType: "INDIVIDUAL", fullName: "Jane Seller", country: "BD" }),
      (err: any) => err?.statusCode === 409
    );
  } finally {
    sellerVerificationRepository.findLatestBySellerId = originalFind;
  }
});

test("submitSellerVerification allows resubmission after REJECTED", async () => {
  const originalFind = sellerVerificationRepository.findLatestBySellerId;
  const originalCreate = sellerVerificationRepository.create;
  const originalFindAdmins = userRepository.findAdminIds;
  const originalCreateNotifications = notificationRepository.createManyIgnoreDuplicates;
  try {
    sellerVerificationRepository.findLatestBySellerId = (async () => makeRecord({ status: "REJECTED", rejectionReason: "Missing info" })) as any;
    sellerVerificationRepository.create = (async (data: any) => makeRecord({ ...data, status: "PENDING" })) as any;
    userRepository.findAdminIds = (async () => []) as any;
    notificationRepository.createManyIgnoreDuplicates = (async () => ({ createdCount: 1 })) as any;
    const result = await submitSellerVerification(sellerId, { verificationType: "BUSINESS", fullName: "Jane Seller", businessName: "Studio", country: "BD" });
    assert.equal(result.status, "PENDING");
    assert.equal(result.verificationType, "BUSINESS");
  } finally {
    sellerVerificationRepository.findLatestBySellerId = originalFind;
    sellerVerificationRepository.create = originalCreate;
    userRepository.findAdminIds = originalFindAdmins;
    notificationRepository.createManyIgnoreDuplicates = originalCreateNotifications;
  }
});

test("getMySellerVerification returns NOT_SUBMITTED when no record exists", async () => {
  const originalFind = sellerVerificationRepository.findLatestBySellerId;
  try {
    sellerVerificationRepository.findLatestBySellerId = (async () => null) as any;
    const result = await getMySellerVerification(sellerId);
    assert.deepEqual(result, { status: "NOT_SUBMITTED", verification: null });
  } finally {
    sellerVerificationRepository.findLatestBySellerId = originalFind;
  }
});

test("getMySellerVerification returns latest verification for seller", async () => {
  const originalFind = sellerVerificationRepository.findLatestBySellerId;
  try {
    sellerVerificationRepository.findLatestBySellerId = (async () => makeRecord({ status: "REJECTED", rejectionReason: "Incomplete" })) as any;
    const result = await getMySellerVerification(sellerId);
    assert.equal(result.status, "REJECTED");
    assert.equal(result.verification?.rejectionReason, "Incomplete");
  } finally {
    sellerVerificationRepository.findLatestBySellerId = originalFind;
  }
});
