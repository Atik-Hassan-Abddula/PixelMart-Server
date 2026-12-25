import test from "node:test";
import assert from "node:assert/strict";
import { sellerVerificationRepository } from "../repositories/seller-verification.repository.js";
import { userRepository } from "../../users/repositories/user.repository.js";
import { adminAuditRepository } from "../../admin-audit/repositories/admin-audit.repository.js";
import { notificationRepository } from "../../notifications/repositories/notification.repository.js";
import {
  approveSellerVerificationAdmin,
  getSellerVerificationByIdAdmin,
  listSellerVerificationsAdmin,
  rejectSellerVerificationAdmin,
} from "./seller-verification.service.js";

const verificationId = "507f1f77bcf86cd799439011";
const reviewerId = "507f1f77bcf86cd799439012";
const sellerId = "507f1f77bcf86cd799439013";

function makeRecord(overrides: Record<string, unknown> = {}) {
  return {
    _id: { toString: () => verificationId },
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

test("listSellerVerificationsAdmin returns paginated items with safe seller info", async () => {
  const origList = sellerVerificationRepository.list;
  const origUsers = userRepository.findUsersByIds;
  try {
    sellerVerificationRepository.list = (async () => ({ items: [makeRecord()], total: 1, page: 1, limit: 20, totalPages: 1 })) as any;
    userRepository.findUsersByIds = (async () => [{ _id: { toString: () => sellerId }, name: "Seller", email: "s@example.com" }]) as any;
    const result = await listSellerVerificationsAdmin({ status: "PENDING", page: 1, limit: 20 });
    assert.equal(result.total, 1);
    assert.equal(result.items[0]?.seller?.email, "s@example.com");
    assert.equal(result.items[0]?.status, "PENDING");
  } finally {
    sellerVerificationRepository.list = origList;
    userRepository.findUsersByIds = origUsers;
  }
});

test("getSellerVerificationByIdAdmin returns 404 when missing", async () => {
  const orig = sellerVerificationRepository.findById;
  try {
    sellerVerificationRepository.findById = (async () => null) as any;
    await assert.rejects(() => getSellerVerificationByIdAdmin(verificationId), (err: any) => err?.statusCode === 404);
  } finally {
    sellerVerificationRepository.findById = orig;
  }
});

test("approveSellerVerificationAdmin approves PENDING and records audit", async () => {
  const origFind = sellerVerificationRepository.findById;
  const origTransition = sellerVerificationRepository.transitionStatus;
  const origUsers = userRepository.findUsersByIds;
  const origAdmins = userRepository.findAdminIds;
  const origCreateNotifications = notificationRepository.createManyIgnoreDuplicates;
  const origAudit = adminAuditRepository.create;
  const audits: any[] = [];
  try {
    sellerVerificationRepository.findById = (async () => makeRecord({ status: "PENDING" })) as any;
    sellerVerificationRepository.transitionStatus = (async () => makeRecord({ status: "APPROVED", reviewedBy: { toString: () => reviewerId }, reviewedAt: new Date("2026-01-02T00:00:00.000Z"), rejectionReason: null })) as any;
    userRepository.findUsersByIds = (async () => []) as any;
    userRepository.findAdminIds = (async () => []) as any;
    notificationRepository.createManyIgnoreDuplicates = (async () => ({ createdCount: 1 })) as any;
    adminAuditRepository.create = (async (input: any) => { audits.push(input); return input; }) as any;

    const result = await approveSellerVerificationAdmin(verificationId, reviewerId, { requestId: "req-1" });
    assert.equal(result.status, "APPROVED");
    assert.equal(audits.length, 1);
    assert.equal(audits[0].action, "SELLER_VERIFICATION_APPROVED");
    assert.equal(audits[0].targetType, "SELLER_VERIFICATION");
  } finally {
    sellerVerificationRepository.findById = origFind;
    sellerVerificationRepository.transitionStatus = origTransition;
    userRepository.findUsersByIds = origUsers;
    userRepository.findAdminIds = origAdmins;
    notificationRepository.createManyIgnoreDuplicates = origCreateNotifications;
    adminAuditRepository.create = origAudit;
  }
});

test("rejectSellerVerificationAdmin rejects PENDING with reason and records audit", async () => {
  const origFind = sellerVerificationRepository.findById;
  const origTransition = sellerVerificationRepository.transitionStatus;
  const origUsers = userRepository.findUsersByIds;
  const origAdmins = userRepository.findAdminIds;
  const origCreateNotifications = notificationRepository.createManyIgnoreDuplicates;
  const origAudit = adminAuditRepository.create;
  const audits: any[] = [];
  try {
    sellerVerificationRepository.findById = (async () => makeRecord({ status: "PENDING" })) as any;
    sellerVerificationRepository.transitionStatus = (async () => makeRecord({ status: "REJECTED", reviewedBy: { toString: () => reviewerId }, reviewedAt: new Date("2026-01-02T00:00:00.000Z"), rejectionReason: "Incomplete docs" })) as any;
    userRepository.findUsersByIds = (async () => []) as any;
    userRepository.findAdminIds = (async () => []) as any;
    notificationRepository.createManyIgnoreDuplicates = (async () => ({ createdCount: 1 })) as any;
    adminAuditRepository.create = (async (input: any) => { audits.push(input); return input; }) as any;

    const result = await rejectSellerVerificationAdmin(verificationId, reviewerId, "Incomplete docs");
    assert.equal(result.status, "REJECTED");
    assert.equal(result.rejectionReason, "Incomplete docs");
    assert.equal(audits[0].action, "SELLER_VERIFICATION_REJECTED");
    assert.equal(audits[0].reason, "Incomplete docs");
  } finally {
    sellerVerificationRepository.findById = origFind;
    sellerVerificationRepository.transitionStatus = origTransition;
    userRepository.findUsersByIds = origUsers;
    userRepository.findAdminIds = origAdmins;
    notificationRepository.createManyIgnoreDuplicates = origCreateNotifications;
    adminAuditRepository.create = origAudit;
  }
});

test("rejectSellerVerificationAdmin requires reason", async () => {
  await assert.rejects(() => rejectSellerVerificationAdmin(verificationId, reviewerId, "   "), (err: any) => err?.statusCode === 400);
});

test("approve/reject return 409 when request is not PENDING", async () => {
  const origFind = sellerVerificationRepository.findById;
  try {
    sellerVerificationRepository.findById = (async () => makeRecord({ status: "APPROVED" })) as any;
    await assert.rejects(() => approveSellerVerificationAdmin(verificationId, reviewerId), (err: any) => err?.statusCode === 409);
    await assert.rejects(() => rejectSellerVerificationAdmin(verificationId, reviewerId, "reason"), (err: any) => err?.statusCode === 409);
  } finally {
    sellerVerificationRepository.findById = origFind;
  }
});

test("invalid ObjectId is rejected", async () => {
  await assert.rejects(() => getSellerVerificationByIdAdmin("bad-id"), (err: any) => err?.statusCode === 400);
});


test("approveSellerVerificationAdmin returns 409 on atomic transition conflict", async () => {
  const origFind = sellerVerificationRepository.findById;
  const origTransition = sellerVerificationRepository.transitionStatus;
  const origUsers = userRepository.findUsersByIds;
  try {
    let calls = 0;
    sellerVerificationRepository.findById = (async () => {
      calls += 1;
      return makeRecord({ status: calls === 1 ? "PENDING" : "REJECTED" });
    }) as any;
    sellerVerificationRepository.transitionStatus = (async () => null) as any;
    userRepository.findUsersByIds = (async () => []) as any;
    await assert.rejects(() => approveSellerVerificationAdmin(verificationId, reviewerId), (err: any) => err?.statusCode === 409);
  } finally {
    sellerVerificationRepository.findById = origFind;
    sellerVerificationRepository.transitionStatus = origTransition;
    userRepository.findUsersByIds = origUsers;
  }
});
