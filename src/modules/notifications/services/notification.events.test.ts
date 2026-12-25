import test from "node:test";
import assert from "node:assert/strict";
import { notificationRepository } from "../repositories/notification.repository.js";
import { userRepository } from "../../users/repositories/user.repository.js";
import {
  getDistinctSellerIds,
  notifyOrderPaid,
  notifyOrderPaymentFailed,
  notifyOrderPlaced,
  notifyProductApproved,
  notifyProductArchived,
  notifyProductDeleted,
  notifyProductRejected,
  notifyProductSubmitted,
  notifyRefundRequested,
  notifyRefundStatusChanged,
  notifyReviewRemoved,
  notifyReviewSubmitted,
  notifyReviewVisibilityChanged,
  notifySellerApplicationApproved,
  notifySellerApplicationRejected,
  notifySellerApplicationSubmitted,
  notifySellerProductUpdated,
  notifySystemAlert,
  notifyUserRegistered,
  notifyUserRoleChangedByAdmin,
  notifyUserStatusChangedByAdmin,
  notifyVerificationApproved,
  notifyVerificationRejected,
  notifyVerificationSubmitted,
} from "./notification.events.js";

const buyerId = "507f1f77bcf86cd799439012";
const sellerA = "507f1f77bcf86cd799439011";
const sellerB = "507f1f77bcf86cd799439014";
const adminA = "507f1f77bcf86cd799439015";
const adminB = "507f1f77bcf86cd799439016";
const actorAdmin = "507f1f77bcf86cd799439017";
const productId = "507f1f77bcf86cd799439021";
const orderId = "507f1f77bcf86cd799439031";
const reviewId = "507f1f77bcf86cd799439041";
const applicationId = "507f1f77bcf86cd799439051";
const verificationId = "507f1f77bcf86cd799439061";
const refundId = "507f1f77bcf86cd799439071";
const targetUserId = "507f1f77bcf86cd799439081";

const orderItems = [
  { sellerId: sellerA, productId, productNameSnapshot: "UI Kit" },
  { sellerId: sellerA, productId: "507f1f77bcf86cd799439022", productNameSnapshot: "Icons" },
  { sellerId: sellerB, productId: "507f1f77bcf86cd799439023", productNameSnapshot: "Font" },
];

async function capture(action: () => Promise<unknown>, admins: string[] = []) {
  const origAdmins = userRepository.findAdminIds;
  const origCreate = notificationRepository.createManyIgnoreDuplicates;
  const drafts: any[] = [];
  let adminExclusions: string[] = [];
  try {
    userRepository.findAdminIds = (async (exclude: string[] = []) => {
      adminExclusions = exclude;
      return admins;
    }) as any;
    notificationRepository.createManyIgnoreDuplicates = (async (items: any[]) => {
      drafts.push(...items);
      return { createdCount: items.length };
    }) as any;
    await action();
    return { drafts, adminExclusions };
  } finally {
    userRepository.findAdminIds = origAdmins;
    notificationRepository.createManyIgnoreDuplicates = origCreate;
  }
}

function forRecipient(drafts: any[], recipientUserId: string) {
  return drafts.filter((d) => d.recipientUserId === recipientUserId);
}

test("getDistinctSellerIds deduplicates sellers and ignores missing ids", () => {
  assert.deepEqual(getDistinctSellerIds(orderItems), [sellerA, sellerB]);
  assert.deepEqual(getDistinctSellerIds([{ sellerId: null }, {}]), []);
});

// ---------------------------------------------------------------------------
// Orders & payments
// ---------------------------------------------------------------------------

test("notifyOrderPlaced notifies buyer, distinct sellers and other admins", async () => {
  const { drafts, adminExclusions } = await capture(
    () => notifyOrderPlaced({ orderId, buyerId, items: orderItems }),
    [buyerId, adminA, adminB]
  );

  // buyer + 2 distinct sellers + 2 admins (buyerId returned by the admin lookup is excluded)
  assert.equal(drafts.length, 5);
  const buyer = forRecipient(drafts, buyerId);
  assert.equal(buyer.length, 1);
  assert.equal(buyer[0].type, "ORDER_PLACED");
  assert.equal(buyer[0].recipientRole, "BUYER");
  assert.equal(buyer[0].entityType, "ORDER");
  assert.equal(buyer[0].entityId, orderId);
  assert.equal(buyer[0].actionUrl, "/dashboard/buyer?tab=orders");
  assert.equal(buyer[0].eventKey, `order-placed:${orderId}`);

  for (const sellerId of [sellerA, sellerB]) {
    const sellerDrafts = forRecipient(drafts, sellerId);
    assert.equal(sellerDrafts.length, 1);
    assert.equal(sellerDrafts[0].type, "ORDER_PLACED");
    assert.equal(sellerDrafts[0].recipientRole, "SELLER");
    assert.equal(sellerDrafts[0].eventKey, `seller-order-placed:${orderId}:${sellerId}`);
    assert.equal(sellerDrafts[0].actionUrl, "/dashboard/seller?tab=orders");
  }

  // Buyer is excluded from the admin broadcast; other admins receive admin drafts.
  assert.deepEqual(adminExclusions, [buyerId]);
  assert.equal(forRecipient(drafts, buyerId).filter((d) => d.recipientRole === "ADMIN").length, 0);
  assert.equal(forRecipient(drafts, adminA).length, 1);
  assert.equal(forRecipient(drafts, adminA)[0].recipientRole, "ADMIN");
  assert.equal(forRecipient(drafts, adminB).length, 1);
});

test("notifyOrderPlaced delivers admin copies to other admins", async () => {
  const { drafts } = await capture(
    () => notifyOrderPlaced({ orderId, buyerId, items: orderItems }),
    [adminA, adminB]
  );
  const adminDrafts = drafts.filter((d) => d.recipientRole === "ADMIN");
  assert.equal(adminDrafts.length, 2);
  assert.ok(adminDrafts.every((d) => d.eventKey === `admin-order-placed:${orderId}`));
  assert.ok(adminDrafts.every((d) => d.actionUrl === "/dashboard/admin?tab=orders"));
});

test("notifyOrderPaid notifies buyer, sellers and admins with stable keys", async () => {
  const { drafts } = await capture(
    () => notifyOrderPaid({ orderId, buyerId, items: orderItems }),
    [adminA]
  );
  assert.equal(drafts.length, 4);
  const buyer = forRecipient(drafts, buyerId)[0];
  assert.equal(buyer.type, "ORDER_PAID");
  assert.equal(buyer.actionUrl, "/dashboard/buyer?tab=downloads");
  assert.equal(buyer.eventKey, `order-paid:${orderId}`);

  const seller = forRecipient(drafts, sellerA)[0];
  assert.equal(seller.type, "ORDER_PAID");
  assert.equal(seller.eventKey, `seller-order-paid:${orderId}:${sellerA}`);

  const admin = forRecipient(drafts, adminA)[0];
  assert.equal(admin.recipientRole, "ADMIN");
  assert.equal(admin.type, "ORDER_PAID");
  assert.equal(admin.eventKey, `admin-order-paid:${orderId}`);
  assert.equal(admin.actionUrl, "/dashboard/admin?tab=payments");
});

test("notifyOrderPaymentFailed maps FAILED and CANCELLED to distinct types and keys", async () => {
  const failed = await capture(
    () => notifyOrderPaymentFailed({ orderId, buyerId, items: orderItems, status: "FAILED" }),
    [adminA]
  );
  assert.equal(failed.drafts.length, 4);
  assert.ok(failed.drafts.every((d) => d.type === "ORDER_PAYMENT_FAILED"));
  assert.equal(forRecipient(failed.drafts, buyerId)[0].eventKey, `order-payment-failed:${orderId}`);
  assert.equal(
    forRecipient(failed.drafts, sellerA)[0].eventKey,
    `seller-order-payment-failed:${orderId}:${sellerA}`
  );
  assert.equal(forRecipient(failed.drafts, adminA)[0].eventKey, `admin-order-payment-failed:${orderId}`);

  const cancelled = await capture(
    () => notifyOrderPaymentFailed({ orderId, buyerId, items: orderItems, status: "CANCELLED" }),
    [adminA]
  );
  assert.ok(cancelled.drafts.every((d) => d.type === "ORDER_CANCELLED"));
  assert.equal(forRecipient(cancelled.drafts, buyerId)[0].eventKey, `order-cancelled:${orderId}`);
  assert.equal(
    forRecipient(cancelled.drafts, sellerA)[0].eventKey,
    `seller-order-cancelled:${orderId}:${sellerA}`
  );
  assert.equal(forRecipient(cancelled.drafts, adminA)[0].eventKey, `admin-order-cancelled:${orderId}`);
});

test("notifySystemAlert notifies admins only with an event-scoped key", async () => {
  const { drafts } = await capture(
    () =>
      notifySystemAlert({
        eventId: "evt_123",
        eventType: "checkout.session.completed",
        errorMessage: "Order recovery failed",
      }),
    [adminA, adminB]
  );
  assert.equal(drafts.length, 2);
  assert.ok(drafts.every((d) => d.type === "SYSTEM_ALERT"));
  assert.ok(drafts.every((d) => d.recipientRole === "ADMIN"));
  assert.ok(drafts.every((d) => d.actorUserId === null));
  assert.ok(drafts.every((d) => d.entityType === "SYSTEM"));
  assert.ok(drafts.every((d) => d.eventKey === "system-alert:webhook:evt_123"));
  assert.ok(drafts.every((d) => d.actionUrl === "/dashboard/admin?tab=overview"));
  assert.ok(drafts[0].message.includes("evt_123"));
  assert.ok(drafts[0].message.includes("checkout.session.completed"));
  assert.ok(drafts[0].message.includes("Order recovery failed"));
});

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

test("notifyProductSubmitted notifies seller and admins with product metadata", async () => {
  const createdAt = new Date("2026-02-01T10:00:00.000Z");
  const { drafts } = await capture(
    () => notifyProductSubmitted({ productId, productName: "UI Kit", sellerId: sellerA, createdAt }),
    [sellerA, adminA]
  );
  const seller = forRecipient(drafts, sellerA)[0];
  assert.equal(seller.type, "PRODUCT_SUBMITTED");
  assert.equal(seller.recipientRole, "SELLER");
  assert.equal(seller.productId, productId);
  assert.equal(seller.eventKey, `product-submitted:${productId}:${createdAt.getTime()}`);
  assert.equal(seller.actionUrl, "/dashboard/seller?tab=products");

  const admin = forRecipient(drafts, adminA)[0];
  assert.equal(admin.type, "PRODUCT_SUBMITTED");
  assert.equal(admin.recipientRole, "ADMIN");
  assert.equal(admin.productId, productId);
  assert.equal(admin.productNameSnapshot, "UI Kit");
  assert.equal(admin.entityType, "PRODUCT");
  assert.equal(admin.eventKey, `admin-product-submitted:${productId}:${createdAt.getTime()}`);
  assert.equal(admin.actionUrl, "/dashboard/admin?tab=products");
});

test("notifySellerProductUpdated notifies only the seller", async () => {
  const { drafts } = await capture(
    () =>
      notifySellerProductUpdated({
        productId,
        productName: "UI Kit",
        sellerId: sellerA,
        updatedAt: new Date("2026-02-02T10:00:00.000Z"),
      }),
    [adminA]
  );
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].recipientUserId, sellerA);
  assert.equal(drafts[0].type, "PRODUCT_UPDATED");
  assert.ok(drafts[0].eventKey.startsWith(`seller-product-updated:${productId}:`));
});

test("notifyProductApproved notifies seller and excludes acting admin from admin copies", async () => {
  const { drafts, adminExclusions } = await capture(
    () =>
      notifyProductApproved({
        productId,
        productName: "UI Kit",
        sellerId: sellerA,
        actorAdminId: actorAdmin,
        updatedAt: new Date("2026-02-03T10:00:00.000Z"),
      }),
    [actorAdmin, adminA]
  );
  assert.equal(forRecipient(drafts, sellerA).length, 1);
  assert.equal(forRecipient(drafts, sellerA)[0].type, "PRODUCT_APPROVED");
  assert.deepEqual(adminExclusions, [actorAdmin, sellerA]);
  assert.equal(forRecipient(drafts, actorAdmin).length, 0);
  assert.equal(forRecipient(drafts, adminA).length, 1);
  assert.equal(forRecipient(drafts, adminA)[0].eventKey, `admin-product-approved:${productId}:${new Date("2026-02-03T10:00:00.000Z").getTime()}`);
});

test("notifyProductRejected includes the rejection reason for seller and admins", async () => {
  const updatedAt = new Date("2026-02-04T10:00:00.000Z");
  const { drafts } = await capture(
    () =>
      notifyProductRejected({
        productId,
        productName: "UI Kit",
        sellerId: sellerA,
        actorAdminId: actorAdmin,
        reason: "Missing preview images",
        updatedAt,
      }),
    [actorAdmin, adminA]
  );
  const seller = forRecipient(drafts, sellerA)[0];
  assert.equal(seller.type, "PRODUCT_REJECTED");
  assert.ok(seller.message.includes("Missing preview images"));
  assert.equal(seller.eventKey, `product-rejected:${productId}:${updatedAt.getTime()}`);

  const admin = forRecipient(drafts, adminA)[0];
  assert.equal(admin.type, "PRODUCT_REJECTED");
  assert.ok(admin.message.includes("Missing preview images"));
  assert.equal(forRecipient(drafts, actorAdmin).length, 0);
});

test("notifyProductArchived by seller notifies seller and affected buyers, not admins", async () => {
  const updatedAt = new Date("2026-02-05T10:00:00.000Z");
  const { drafts, adminExclusions } = await capture(
    () =>
      notifyProductArchived({
        productId,
        productName: "UI Kit",
        sellerId: sellerA,
        actorUserId: sellerA,
        actorRole: "SELLER",
        updatedAt,
        affectedBuyerIds: [buyerId, sellerA, "507f1f77bcf86cd799439013"],
      }),
    [adminA]
  );
  // seller + 2 distinct buyers (sellerA duplicated as buyer is excluded); no admins for seller action
  assert.equal(drafts.length, 3);
  assert.equal(forRecipient(drafts, sellerA)[0].type, "PRODUCT_ARCHIVED");
  assert.equal(forRecipient(drafts, sellerA)[0].message.includes("administrator"), false);
  assert.equal(forRecipient(drafts, buyerId)[0].type, "PRODUCT_UNAVAILABLE");
  assert.equal(forRecipient(drafts, buyerId)[0].recipientRole, "BUYER");
  assert.equal(
    forRecipient(drafts, buyerId)[0].eventKey,
    `product-unavailable:${productId}:${updatedAt.getTime()}`
  );
  assert.equal(forRecipient(drafts, buyerId)[0].actionUrl, "/dashboard/buyer?tab=downloads");
  assert.equal(forRecipient(drafts, adminA).length, 0);
  assert.deepEqual(adminExclusions, []);
});

test("notifyProductArchived by admin notifies seller, buyers and other admins", async () => {
  const updatedAt = new Date("2026-02-06T10:00:00.000Z");
  const { drafts } = await capture(
    () =>
      notifyProductArchived({
        productId,
        productName: "UI Kit",
        sellerId: sellerA,
        actorUserId: actorAdmin,
        actorRole: "ADMIN",
        updatedAt,
        affectedBuyerIds: [buyerId, actorAdmin],
      }),
    [actorAdmin, adminA]
  );
  const seller = forRecipient(drafts, sellerA)[0];
  assert.ok(seller.message.includes("administrator"));
  const admin = forRecipient(drafts, adminA)[0];
  assert.equal(admin.type, "PRODUCT_ARCHIVED");
  assert.equal(admin.eventKey, `admin-product-archived:${productId}:${updatedAt.getTime()}`);
  assert.equal(forRecipient(drafts, actorAdmin).length, 0);
  assert.equal(forRecipient(drafts, buyerId).length, 1);
});

test("notifyProductDeleted uses a deterministic delete key for buyers and clears deleted entity id", async () => {
  const { drafts } = await capture(() =>
    notifyProductDeleted({
      productId,
      productName: "UI Kit",
      sellerId: sellerA,
      affectedBuyerIds: [buyerId, sellerA, buyerId],
    })
  );
  assert.equal(drafts.length, 2);
  const seller = forRecipient(drafts, sellerA)[0];
  assert.equal(seller.type, "PRODUCT_DELETED");
  assert.equal(seller.entityId, null);
  assert.equal(seller.eventKey, `product-deleted:${productId}`);

  const buyer = forRecipient(drafts, buyerId)[0];
  assert.equal(buyer.type, "PRODUCT_UNAVAILABLE");
  assert.equal(buyer.entityId, null);
  assert.equal(buyer.eventKey, `product-unavailable:${productId}:deleted`);
  assert.equal(buyer.actionUrl, "/dashboard/buyer?tab=downloads");
});

// ---------------------------------------------------------------------------
// Verifications & applications
// ---------------------------------------------------------------------------

test("notifyVerificationSubmitted notifies seller and admins", async () => {
  const { drafts } = await capture(
    () => notifyVerificationSubmitted({ verificationId, sellerId: sellerA }),
    [adminA]
  );
  assert.equal(drafts.length, 2);
  assert.equal(forRecipient(drafts, sellerA)[0].type, "VERIFICATION_SUBMITTED");
  assert.equal(forRecipient(drafts, sellerA)[0].entityType, "SELLER_VERIFICATION");
  assert.equal(forRecipient(drafts, sellerA)[0].entityId, verificationId);
  assert.equal(
    forRecipient(drafts, sellerA)[0].actionUrl,
    "/dashboard/seller?tab=verification"
  );
  assert.equal(forRecipient(drafts, adminA)[0].type, "VERIFICATION_SUBMITTED");
  assert.equal(forRecipient(drafts, adminA)[0].eventKey, `admin-verification-submitted:${verificationId}`);
});

test("notifyVerificationApproved notifies seller and other admins only", async () => {
  const { drafts } = await capture(
    () =>
      notifyVerificationApproved({
        verificationId,
        sellerId: sellerA,
        actorAdminId: actorAdmin,
      }),
    [actorAdmin, adminA]
  );
  assert.equal(forRecipient(drafts, sellerA)[0].type, "VERIFICATION_APPROVED");
  assert.equal(forRecipient(drafts, sellerA)[0].eventKey, `verification-approved:${verificationId}`);
  assert.equal(forRecipient(drafts, actorAdmin).length, 0);
  assert.equal(forRecipient(drafts, adminA)[0].eventKey, `admin-verification-approved:${verificationId}`);
});

test("notifyVerificationRejected includes reason for seller and admins", async () => {
  const { drafts } = await capture(
    () =>
      notifyVerificationRejected({
        verificationId,
        sellerId: sellerA,
        actorAdminId: actorAdmin,
        reason: "Document unreadable",
      }),
    [actorAdmin, adminA]
  );
  const seller = forRecipient(drafts, sellerA)[0];
  assert.equal(seller.type, "VERIFICATION_REJECTED");
  assert.equal(seller.eventKey, `verification-rejected:${verificationId}`);
  assert.ok(seller.message.includes("Document unreadable"));
  assert.ok(forRecipient(drafts, adminA)[0].message.includes("Document unreadable"));
  assert.equal(forRecipient(drafts, actorAdmin).length, 0);
});

test("notifySellerApplicationSubmitted notifies applicant and admins", async () => {
  const { drafts } = await capture(
    () =>
      notifySellerApplicationSubmitted({
        applicationId,
        applicantId: buyerId,
        storeName: "Pixel Studio",
      }),
    [adminA]
  );
  const applicant = forRecipient(drafts, buyerId)[0];
  assert.equal(applicant.type, "SELLER_APPLICATION_SUBMITTED");
  assert.equal(applicant.recipientRole, "BUYER");
  assert.equal(applicant.actionUrl, "/dashboard/buyer?tab=become-seller");
  assert.ok(applicant.message.includes("Pixel Studio"));
  assert.equal(forRecipient(drafts, adminA)[0].type, "SELLER_APPLICATION_SUBMITTED");
});

test("notifySellerApplicationApproved notifies applicant as SELLER and admins get SELLER_REGISTERED", async () => {
  const { drafts } = await capture(
    () =>
      notifySellerApplicationApproved({
        applicationId,
        applicantId: buyerId,
        storeName: "Pixel Studio",
        actorAdminId: actorAdmin,
      }),
    [actorAdmin, adminA]
  );
  const applicant = forRecipient(drafts, buyerId)[0];
  assert.equal(applicant.type, "SELLER_APPLICATION_APPROVED");
  assert.equal(applicant.recipientRole, "SELLER");
  assert.equal(applicant.actionUrl, "/dashboard/seller");
  assert.equal(applicant.eventKey, `seller-application-approved:${applicationId}`);

  const admin = forRecipient(drafts, adminA);
  assert.equal(admin.length, 1);
  assert.equal(admin[0].type, "SELLER_REGISTERED");
  assert.equal(admin[0].eventKey, `admin-seller-application-approved:${applicationId}`);
  assert.equal(forRecipient(drafts, actorAdmin).length, 0);
});

test("notifySellerApplicationRejected notifies applicant and other admins", async () => {
  const { drafts } = await capture(
    () =>
      notifySellerApplicationRejected({
        applicationId,
        applicantId: buyerId,
        storeName: "Pixel Studio",
        actorAdminId: actorAdmin,
      }),
    [actorAdmin, adminA]
  );
  assert.equal(forRecipient(drafts, buyerId)[0].type, "SELLER_APPLICATION_REJECTED");
  assert.equal(forRecipient(drafts, buyerId)[0].recipientRole, "BUYER");
  assert.equal(forRecipient(drafts, adminA)[0].type, "SELLER_APPLICATION_REJECTED");
  assert.equal(forRecipient(drafts, actorAdmin).length, 0);
});

// ---------------------------------------------------------------------------
// Reviews
// ---------------------------------------------------------------------------

test("notifyReviewSubmitted notifies buyer and seller (unless seller is the buyer)", async () => {
  const { drafts } = await capture(() =>
    notifyReviewSubmitted({
      reviewId,
      productId,
      productName: "UI Kit",
      sellerId: sellerA,
      buyerId,
      rating: 4,
    })
  );
  assert.equal(drafts.length, 2);
  assert.equal(forRecipient(drafts, buyerId)[0].type, "REVIEW_SUBMITTED");
  const seller = forRecipient(drafts, sellerA)[0];
  assert.equal(seller.type, "NEW_REVIEW_RECEIVED");
  assert.ok(seller.message.includes("4-star"));
  assert.equal(seller.eventKey, `seller-new-review:${reviewId}`);

  const selfReview = await capture(() =>
    notifyReviewSubmitted({
      reviewId,
      productId,
      productName: "UI Kit",
      sellerId: buyerId,
      buyerId,
      rating: 5,
    })
  );
  assert.equal(selfReview.drafts.length, 1);
  assert.equal(selfReview.drafts[0].recipientUserId, buyerId);

  const noSeller = await capture(() =>
    notifyReviewSubmitted({
      reviewId,
      productId,
      productName: "UI Kit",
      sellerId: "",
      buyerId,
      rating: 5,
    })
  );
  assert.equal(noSeller.drafts.length, 1);
});

test("notifyReviewVisibilityChanged notifies buyer and seller with reason when hidden, and on restore", async () => {
  const changedAt = new Date("2026-03-01T00:00:00.000Z");
  const hidden = await capture(() =>
    notifyReviewVisibilityChanged({
      reviewId,
      productId,
      productName: "UI Kit",
      sellerId: sellerA,
      buyerId,
      visibilityStatus: "HIDDEN",
      actorAdminId: actorAdmin,
      moderationReason: "Spam content",
      changedAt,
    })
  );
  assert.equal(hidden.drafts.length, 2);
  const buyerDraft = forRecipient(hidden.drafts, buyerId)[0];
  assert.equal(buyerDraft.type, "REVIEW_HIDDEN");
  assert.equal(buyerDraft.eventKey, `review-hidden:${reviewId}:${changedAt.getTime()}`);
  assert.ok(buyerDraft.message.includes("Spam content"));
  const sellerDraft = forRecipient(hidden.drafts, sellerA)[0];
  assert.equal(sellerDraft.type, "REVIEW_HIDDEN");
  assert.equal(sellerDraft.eventKey, `seller-review-hidden:${reviewId}:${changedAt.getTime()}`);
  assert.equal(sellerDraft.actionUrl, "/dashboard/seller?tab=reviews");

  const restored = await capture(() =>
    notifyReviewVisibilityChanged({
      reviewId,
      productId,
      productName: "UI Kit",
      sellerId: null,
      buyerId,
      visibilityStatus: "VISIBLE",
      actorAdminId: actorAdmin,
      changedAt,
    })
  );
  assert.equal(restored.drafts.length, 1);
  assert.equal(restored.drafts[0].type, "REVIEW_RESTORED");
  assert.equal(restored.drafts[0].eventKey, `review-restored:${reviewId}:${changedAt.getTime()}`);
});

test("notifyReviewRemoved notifies buyer and seller with reason", async () => {
  const { drafts } = await capture(() =>
    notifyReviewRemoved({
      reviewId,
      productId,
      productName: "UI Kit",
      sellerId: sellerA,
      buyerId,
      actorAdminId: actorAdmin,
      reason: "Abusive language",
    })
  );
  assert.equal(drafts.length, 2);
  const buyerDraft = forRecipient(drafts, buyerId)[0];
  assert.equal(buyerDraft.type, "REVIEW_REMOVED");
  assert.equal(buyerDraft.eventKey, `review-removed:${reviewId}`);
  assert.ok(buyerDraft.message.includes("Abusive language"));
  const sellerDraft = forRecipient(drafts, sellerA)[0];
  assert.equal(sellerDraft.type, "REVIEW_REMOVED");
  assert.equal(sellerDraft.eventKey, `seller-review-removed:${reviewId}`);
});

// ---------------------------------------------------------------------------
// Accounts, roles & platform events
// ---------------------------------------------------------------------------

test("notifyUserRegistered ignores non-ObjectId user ids and notifies admins for valid ids", async () => {
  const invalid = await capture(() => notifyUserRegistered({ userId: "user_abc", name: "Jane" }), [adminA]);
  assert.equal(invalid.drafts.length, 0);

  const valid = await capture(
    () => notifyUserRegistered({ userId: targetUserId, name: "Jane Buyer" }),
    [targetUserId, adminA]
  );
  assert.equal(valid.drafts.length, 1);
  assert.equal(valid.drafts[0].recipientUserId, adminA);
  assert.equal(valid.drafts[0].type, "USER_REGISTERED");
  assert.equal(valid.drafts[0].eventKey, `user-registered:${targetUserId}`);
  assert.equal(valid.drafts[0].actorUserId, targetUserId);
  assert.ok(valid.drafts[0].message.includes("Jane Buyer"));
  assert.deepEqual(valid.adminExclusions, [targetUserId]);
});

test("notifyUserStatusChangedByAdmin notifies target and other admins", async () => {
  const changedAt = new Date("2026-03-02T00:00:00.000Z");
  const blocked = await capture(
    () =>
      notifyUserStatusChangedByAdmin({
        actorAdminId: actorAdmin,
        targetUserId,
        targetName: "Jane Buyer",
        status: "BLOCKED",
        changedAt,
      }),
    [actorAdmin, adminA]
  );
  const target = forRecipient(blocked.drafts, targetUserId)[0];
  assert.equal(target.type, "ACCOUNT_STATUS_CHANGED");
  assert.equal(target.recipientRole, null);
  assert.equal(target.actionUrl, "/dashboard/profile");
  assert.equal(target.eventKey, `user-blocked:${targetUserId}:${changedAt.getTime()}`);

  const admin = forRecipient(blocked.drafts, adminA)[0];
  assert.equal(admin.type, "USER_BLOCKED");
  assert.equal(admin.eventKey, `admin-user-blocked:${targetUserId}:${changedAt.getTime()}`);
  assert.equal(forRecipient(blocked.drafts, actorAdmin).length, 0);

  const unblocked = await capture(
    () =>
      notifyUserStatusChangedByAdmin({
        actorAdminId: actorAdmin,
        targetUserId,
        targetName: "Jane Buyer",
        status: "ACTIVE",
        changedAt,
      }),
    [actorAdmin, adminA]
  );
  assert.equal(forRecipient(unblocked.drafts, targetUserId)[0].type, "ACCOUNT_STATUS_CHANGED");
  assert.equal(forRecipient(unblocked.drafts, adminA)[0].type, "USER_UNBLOCKED");
  assert.equal(
    forRecipient(unblocked.drafts, targetUserId)[0].eventKey,
    `user-unblocked:${targetUserId}:${changedAt.getTime()}`
  );
});

test("notifyUserRoleChangedByAdmin notifies target, admins, and emits SELLER_REGISTERED on seller grant", async () => {
  const changedAt = new Date("2026-03-03T00:00:00.000Z");
  const toSeller = await capture(
    () =>
      notifyUserRoleChangedByAdmin({
        actorAdminId: actorAdmin,
        targetUserId,
        targetName: "Jane Buyer",
        previousRole: "BUYER",
        newRole: "SELLER",
        changedAt,
      }),
    [actorAdmin, adminA]
  );

  const target = forRecipient(toSeller.drafts, targetUserId)[0];
  assert.equal(target.type, "USER_ROLE_CHANGED");
  assert.equal(target.recipientRole, "SELLER");
  assert.equal(target.actionUrl, "/dashboard/seller");
  assert.equal(
    target.eventKey,
    `user-role-changed:${targetUserId}:SELLER:${changedAt.getTime()}`
  );

  const adminDrafts = forRecipient(toSeller.drafts, adminA);
  assert.equal(adminDrafts.length, 2);
  assert.equal(adminDrafts[0].type, "USER_ROLE_CHANGED");
  assert.equal(adminDrafts[1].type, "SELLER_REGISTERED");
  assert.equal(adminDrafts[1].eventKey, `admin-new-seller:${targetUserId}:${changedAt.getTime()}`);
  assert.equal(forRecipient(toSeller.drafts, actorAdmin).length, 0);

  const toAdmin = await capture(
    () =>
      notifyUserRoleChangedByAdmin({
        actorAdminId: actorAdmin,
        targetUserId,
        targetName: "Jane Buyer",
        previousRole: "BUYER",
        newRole: "ADMIN",
        changedAt,
      }),
    [actorAdmin, adminA]
  );
  assert.equal(forRecipient(toAdmin.drafts, targetUserId)[0].actionUrl, "/dashboard/admin");
  assert.equal(forRecipient(toAdmin.drafts, adminA).length, 1);
  assert.ok(toAdmin.drafts.every((d) => d.type !== "SELLER_REGISTERED"));

  const toBuyer = await capture(
    () =>
      notifyUserRoleChangedByAdmin({
        actorAdminId: actorAdmin,
        targetUserId,
        targetName: "Jane Buyer",
        previousRole: "SELLER",
        newRole: "BUYER",
        changedAt,
      }),
    [adminA]
  );
  assert.equal(forRecipient(toBuyer.drafts, targetUserId)[0].actionUrl, "/dashboard/buyer");
});

// ---------------------------------------------------------------------------
// Refunds
// ---------------------------------------------------------------------------

test("notifyRefundRequested notifies buyer, sellers and admins", async () => {
  const { drafts } = await capture(
    () => notifyRefundRequested({ refundId, orderId, buyerId, items: orderItems }),
    [buyerId, adminA]
  );
  assert.equal(drafts.length, 4);
  const buyer = forRecipient(drafts, buyerId)[0];
  assert.equal(buyer.type, "REFUND_REQUESTED");
  assert.equal(buyer.entityType, "REFUND");
  assert.equal(buyer.entityId, refundId);
  assert.equal(buyer.eventKey, `refund-requested:${refundId}`);
  assert.equal(buyer.actionUrl, "/dashboard/buyer?tab=orders");

  assert.equal(forRecipient(drafts, sellerA)[0].eventKey, `seller-refund-requested:${refundId}:${sellerA}`);
  assert.equal(forRecipient(drafts, adminA)[0].eventKey, `admin-refund-requested:${refundId}`);
  assert.equal(forRecipient(drafts, adminA)[0].actionUrl, "/dashboard/admin?tab=refunds");
});

test("notifyRefundStatusChanged covers approved, rejected (with reason) and processed", async () => {
  const approved = await capture(
    () =>
      notifyRefundStatusChanged({
        refundId,
        orderId,
        buyerId,
        items: orderItems,
        status: "APPROVED",
        actorAdminId: actorAdmin,
      }),
    [actorAdmin, adminA]
  );
  assert.ok(approved.drafts.every((d) => d.type === "REFUND_APPROVED"));
  assert.equal(forRecipient(approved.drafts, buyerId)[0].eventKey, `refund-approved:${refundId}`);
  assert.equal(
    forRecipient(approved.drafts, sellerA)[0].eventKey,
    `seller-refund-approved:${refundId}:${sellerA}`
  );
  assert.equal(forRecipient(approved.drafts, adminA)[0].eventKey, `admin-refund-approved:${refundId}`);
  assert.equal(forRecipient(approved.drafts, actorAdmin).length, 0);

  const rejected = await capture(
    () =>
      notifyRefundStatusChanged({
        refundId,
        orderId,
        buyerId,
        items: orderItems,
        status: "REJECTED",
        actorAdminId: actorAdmin,
        rejectionReason: "Outside refund window",
      }),
    [actorAdmin, adminA]
  );
  assert.ok(rejected.drafts.every((d) => d.type === "REFUND_REJECTED"));
  const rejectedBuyer = forRecipient(rejected.drafts, buyerId)[0];
  assert.ok(rejectedBuyer.message.includes("Outside refund window"));
  assert.equal(rejectedBuyer.eventKey, `refund-rejected:${refundId}`);
  // Sellers do not receive the private buyer rejection reason.
  assert.equal(forRecipient(rejected.drafts, sellerA)[0].message.includes("Outside refund window"), false);
  assert.equal(forRecipient(rejected.drafts, adminA)[0].eventKey, `admin-refund-rejected:${refundId}`);

  const processed = await capture(
    () =>
      notifyRefundStatusChanged({
        refundId,
        orderId,
        buyerId,
        items: orderItems,
        status: "PROCESSED",
        actorAdminId: actorAdmin,
      }),
    [actorAdmin, adminA]
  );
  assert.ok(processed.drafts.every((d) => d.type === "REFUND_PROCESSED"));
  assert.equal(forRecipient(processed.drafts, buyerId)[0].eventKey, `refund-processed:${refundId}`);
  assert.equal(forRecipient(processed.drafts, adminA)[0].eventKey, `admin-refund-processed:${refundId}`);
  assert.equal(forRecipient(processed.drafts, actorAdmin).length, 0);
});

test("all generated event keys fit the schema limit and all action URLs are relative", async () => {
  const runs = await Promise.all([
    capture(() => notifyOrderPlaced({ orderId, buyerId, items: orderItems }), [adminA]),
    capture(() => notifyOrderPaid({ orderId, buyerId, items: orderItems }), [adminA]),
    capture(
      () => notifyOrderPaymentFailed({ orderId, buyerId, items: orderItems, status: "FAILED" }),
      [adminA]
    ),
    capture(
      () =>
        notifySystemAlert({
          eventId: "evt_" + "x".repeat(200),
          eventType: "y".repeat(200),
          errorMessage: "z".repeat(1000),
        }),
      [adminA]
    ),
    capture(
      () =>
        notifyProductArchived({
          productId,
          productName: "P".repeat(300),
          sellerId: sellerA,
          actorUserId: actorAdmin,
          actorRole: "ADMIN",
          updatedAt: new Date(),
          affectedBuyerIds: [buyerId],
        }),
      [adminA]
    ),
    capture(
      () =>
        notifyRefundStatusChanged({
          refundId,
          orderId,
          buyerId,
          items: orderItems,
          status: "REJECTED",
          actorAdminId: actorAdmin,
          rejectionReason: "r".repeat(2000),
        }),
      [adminA]
    ),
  ]);

  for (const run of runs) {
    for (const draft of run.drafts) {
      assert.ok(draft.eventKey.length <= 120, `eventKey too long: ${draft.eventKey.length}`);
      if (draft.actionUrl !== null) {
        assert.ok(draft.actionUrl.startsWith("/"));
        assert.ok(!draft.actionUrl.startsWith("//"));
        assert.ok(draft.actionUrl.length <= 500);
      }
    }
  }
});
