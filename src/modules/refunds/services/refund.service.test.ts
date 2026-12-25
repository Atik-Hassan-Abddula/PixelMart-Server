import test from "node:test";
import assert from "node:assert/strict";
import { refundRepository } from "../repositories/refund.repository.js";
import { orderRepository } from "../../orders/repositories/order.repository.js";
import { paymentRepository } from "../../payments/repositories/payment.repository.js";
import { userRepository } from "../../users/repositories/user.repository.js";
import { adminAuditRepository } from "../../admin-audit/repositories/admin-audit.repository.js";
import { notificationRepository } from "../../notifications/repositories/notification.repository.js";
import {
  approveRefundAsAdmin,
  createRefundRequest,
  listAdminRefundRequests,
  listMyRefundRequests,
  processRefundAsAdmin,
  rejectRefundAsAdmin,
} from "./refund.service.js";

const orderId = "507f1f77bcf86cd799439031";
const buyerId = "507f1f77bcf86cd799439012";
const otherBuyerId = "507f1f77bcf86cd799439013";
const sellerId = "507f1f77bcf86cd799439011";
const productId = "507f1f77bcf86cd799439021";
const paymentId = "507f1f77bcf86cd799439091";
const refundId = "507f1f77bcf86cd799439071";
const adminId = "507f1f77bcf86cd799439017";
const otherAdminId = "507f1f77bcf86cd799439015";

const origPaymentFind = paymentRepository.findById;

function makeOrder(overrides: Record<string, unknown> = {}) {
  return {
    _id: { toString: () => orderId },
    buyerId: { toString: () => buyerId },
    paymentStatus: "PAID",
    paymentId: { toString: () => paymentId },
    total: 49.5,
    currency: "USD",
    items: [{ sellerId, productId, productNameSnapshot: "UI Kit" }],
    ...overrides,
  };
}

function makePayment(overrides: Record<string, unknown> = {}) {
  return {
    _id: { toString: () => paymentId },
    orderId: { toString: () => orderId },
    buyerId: { toString: () => buyerId },
    status: "SUCCEEDED",
    amount: 49.5,
    currency: "USD",
    ...overrides,
  };
}

function makeRefund(overrides: Record<string, unknown> = {}) {
  return {
    _id: { toString: () => refundId },
    orderId: { toString: () => orderId },
    buyerId: { toString: () => buyerId },
    paymentId: { toString: () => paymentId },
    amount: 49.5,
    currency: "USD",
    reason: "Not as described",
    status: "PENDING",
    reviewedBy: null,
    reviewedAt: null,
    rejectionReason: null,
    processedBy: null,
    processedAt: null,
    createdAt: new Date("2026-04-01T00:00:00.000Z"),
    updatedAt: new Date("2026-04-01T00:00:00.000Z"),
    ...overrides,
  };
}

const buyerUsers = [
  { _id: { toString: () => buyerId }, name: "Jane Buyer", email: "jane@example.com" },
];

function stubNotificationsAndAudit(admins: string[] = []) {
  const origFindAdmins = userRepository.findAdminIds;
  const origFindUsers = userRepository.findUsersByIds;
  const origCreateNotifications = notificationRepository.createManyIgnoreDuplicates;
  const origAuditCreate = adminAuditRepository.create;
  const notifications: any[] = [];
  const audits: any[] = [];

  userRepository.findAdminIds = (async () => admins) as any;
  userRepository.findUsersByIds = (async () => buyerUsers) as any;
  notificationRepository.createManyIgnoreDuplicates = (async (items: any[]) => {
    notifications.push(...items);
    return { createdCount: items.length };
  }) as any;
  adminAuditRepository.create = (async (input: any) => {
    audits.push(input);
    return input;
  }) as any;

  return {
    notifications,
    audits,
    restore() {
      userRepository.findAdminIds = origFindAdmins;
      userRepository.findUsersByIds = origFindUsers;
      notificationRepository.createManyIgnoreDuplicates = origCreateNotifications;
      adminAuditRepository.create = origAuditCreate;
    },
  };
}

// ---------------------------------------------------------------------------
// createRefundRequest
// ---------------------------------------------------------------------------

test("createRefundRequest derives amount/currency/payment server-side and notifies buyer, sellers and admins", async () => {
  const origFindOrder = orderRepository.findByIdAndBuyerId;
  const origFindOpen = refundRepository.findOpenByOrderId;
  const origCreate = refundRepository.create;
  const stubs = stubNotificationsAndAudit([otherAdminId]);
  let createdWith: any = null;

  try {
    orderRepository.findByIdAndBuyerId = (async () => makeOrder()) as any;
    paymentRepository.findById = (async () => makePayment()) as any;
    refundRepository.findOpenByOrderId = (async () => null) as any;
    refundRepository.create = (async (data: any) => {
      createdWith = data;
      return makeRefund({ amount: data.amount, currency: data.currency, reason: data.reason });
    }) as any;

    const result = await createRefundRequest(buyerId, { orderId, reason: "  Damaged file  " });

    assert.equal(result.status, "PENDING");
    assert.equal(result.amount, 49.5);
    assert.equal(result.currency, "USD");
    assert.equal(result.paymentId, paymentId);
    assert.equal(result.reason, "Damaged file");
    assert.deepEqual(createdWith, {
      orderId,
      buyerId,
      paymentId,
      amount: 49.5,
      currency: "USD",
      reason: "Damaged file",
    });

    const buyerDraft = stubs.notifications.find((n) => n.recipientUserId === buyerId);
    assert.equal(buyerDraft?.type, "REFUND_REQUESTED");
    assert.equal(buyerDraft?.eventKey, `refund-requested:${refundId}`);
    const sellerDraft = stubs.notifications.find((n) => n.recipientUserId === sellerId);
    assert.equal(sellerDraft?.eventKey, `seller-refund-requested:${refundId}:${sellerId}`);
    const adminDraft = stubs.notifications.find((n) => n.recipientUserId === otherAdminId);
    assert.equal(adminDraft?.eventKey, `admin-refund-requested:${refundId}`);
  } finally {
    orderRepository.findByIdAndBuyerId = origFindOrder;
    paymentRepository.findById = origPaymentFind;
    refundRepository.findOpenByOrderId = origFindOpen;
    refundRepository.create = origCreate;
    stubs.restore();
  }
});

test("createRefundRequest rejects orders not owned by the buyer with 404", async () => {
  const origFindOrder = orderRepository.findByIdAndBuyerId;
  try {
    orderRepository.findByIdAndBuyerId = (async () => null) as any;
    await assert.rejects(
      () => createRefundRequest(otherBuyerId, { orderId, reason: "Mine now" }),
      (err: any) => err?.statusCode === 404
    );
  } finally {
    orderRepository.findByIdAndBuyerId = origFindOrder;
  }
});

test("createRefundRequest rejects unpaid orders and ineligible payments with 409", async () => {
  const origFindOrder = orderRepository.findByIdAndBuyerId;
  const origPayFind = paymentRepository.findById;
  try {
    orderRepository.findByIdAndBuyerId = (async () => makeOrder({ paymentStatus: "PENDING_PAYMENT" })) as any;
    await assert.rejects(
      () => createRefundRequest(buyerId, { orderId, reason: "Changed mind" }),
      (err: any) => err?.statusCode === 409
    );

    orderRepository.findByIdAndBuyerId = (async () => makeOrder({ paymentId: null })) as any;
    await assert.rejects(
      () => createRefundRequest(buyerId, { orderId, reason: "Changed mind" }),
      (err: any) => err?.statusCode === 409
    );

    orderRepository.findByIdAndBuyerId = (async () => makeOrder()) as any;
    paymentRepository.findById = (async () => makePayment({ status: "PENDING" })) as any;
    await assert.rejects(
      () => createRefundRequest(buyerId, { orderId, reason: "Changed mind" }),
      (err: any) => err?.statusCode === 409
    );

    paymentRepository.findById = (async () => makePayment({ buyerId: { toString: () => otherBuyerId } })) as any;
    await assert.rejects(
      () => createRefundRequest(buyerId, { orderId, reason: "Changed mind" }),
      (err: any) => err?.statusCode === 409
    );
  } finally {
    orderRepository.findByIdAndBuyerId = origFindOrder;
    paymentRepository.findById = origPayFind;
  }
});

test("createRefundRequest rejects when an open refund request already exists", async () => {
  const origFindOrder = orderRepository.findByIdAndBuyerId;
  const origPayFind = paymentRepository.findById;
  const origFindOpen = refundRepository.findOpenByOrderId;
  try {
    orderRepository.findByIdAndBuyerId = (async () => makeOrder()) as any;
    paymentRepository.findById = (async () => makePayment()) as any;
    refundRepository.findOpenByOrderId = (async () => makeRefund()) as any;
    await assert.rejects(
      () => createRefundRequest(buyerId, { orderId, reason: "Duplicate" }),
      (err: any) => err?.statusCode === 409 && /already open/i.test(err.message)
    );
  } finally {
    orderRepository.findByIdAndBuyerId = origFindOrder;
    paymentRepository.findById = origPayFind;
    refundRepository.findOpenByOrderId = origFindOpen;
  }
});

test("createRefundRequest maps duplicate-key races to 409", async () => {
  const origFindOrder = orderRepository.findByIdAndBuyerId;
  const origPayFind = paymentRepository.findById;
  const origFindOpen = refundRepository.findOpenByOrderId;
  const origCreate = refundRepository.create;
  try {
    orderRepository.findByIdAndBuyerId = (async () => makeOrder()) as any;
    paymentRepository.findById = (async () => makePayment()) as any;
    refundRepository.findOpenByOrderId = (async () => null) as any;
    refundRepository.create = (async () => {
      throw Object.assign(new Error("E11000 duplicate key"), { code: 11000 });
    }) as any;

    await assert.rejects(
      () => createRefundRequest(buyerId, { orderId, reason: "Race" }),
      (err: any) => err?.statusCode === 409 && /already open/i.test(err.message)
    );
  } finally {
    orderRepository.findByIdAndBuyerId = origFindOrder;
    paymentRepository.findById = origPayFind;
    refundRepository.findOpenByOrderId = origFindOpen;
    refundRepository.create = origCreate;
  }
});

// ---------------------------------------------------------------------------
// List endpoints
// ---------------------------------------------------------------------------

test("listMyRefundRequests scopes to the buyer and serializes DTO fields", async () => {
  const origList = refundRepository.listByBuyerPaginated;
  let captured: any = null;
  try {
    refundRepository.listByBuyerPaginated = (async (options: any) => {
      captured = options;
      return {
        items: [makeRefund({ status: "REJECTED", rejectionReason: "No", reviewedBy: { toString: () => adminId } })],
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      };
    }) as any;

    const result = await listMyRefundRequests(buyerId, { page: 1, limit: 20 });
    assert.equal(captured.buyerId, buyerId);
    assert.equal(result.items[0]?.status, "REJECTED");
    assert.equal(result.items[0]?.rejectionReason, "No");
    assert.equal(result.items[0]?.reviewedBy, adminId);
    assert.equal(result.items[0]?.amount, 49.5);
  } finally {
    refundRepository.listByBuyerPaginated = origList;
  }
});

test("listAdminRefundRequests passes status filter and attaches safe buyer info", async () => {
  const origList = refundRepository.listAdminPaginated;
  const origFindUsers = userRepository.findUsersByIds;
  let captured: any = null;
  try {
    refundRepository.listAdminPaginated = (async (filters: any) => {
      captured = filters;
      return { items: [makeRefund()], total: 1, page: 1, limit: 20, totalPages: 1 };
    }) as any;
    userRepository.findUsersByIds = (async () => buyerUsers) as any;

    const result = await listAdminRefundRequests({ status: "PENDING", page: 1, limit: 20 });
    assert.equal(captured.status, "PENDING");
    assert.equal(result.items[0]?.buyer?.email, "jane@example.com");
    assert.equal(result.items[0]?.buyer?.name, "Jane Buyer");
    assert.equal((result.items[0] as any).password, undefined);
  } finally {
    refundRepository.listAdminPaginated = origList;
    userRepository.findUsersByIds = origFindUsers;
  }
});

// ---------------------------------------------------------------------------
// approveRefundAsAdmin
// ---------------------------------------------------------------------------

test("approveRefundAsAdmin transitions PENDING -> APPROVED, records audit and notifies", async () => {
  const origFind = refundRepository.findById;
  const origTransition = refundRepository.transitionStatus;
  const origOrderFind = orderRepository.findById;
  const stubs = stubNotificationsAndAudit([adminId, otherAdminId]);
  let transitionArgs: any = null;

  try {
    refundRepository.findById = (async () => makeRefund({ status: "PENDING" })) as any;
    refundRepository.transitionStatus = (async (options: any) => {
      transitionArgs = options;
      return makeRefund({
        status: "APPROVED",
        reviewedBy: { toString: () => adminId },
        reviewedAt: new Date("2026-04-02T00:00:00.000Z"),
      });
    }) as any;
    orderRepository.findById = (async () => makeOrder()) as any;

    const result = await approveRefundAsAdmin({ refundId, actorUserId: adminId, requestId: "req-approve" });

    assert.equal(result.status, "APPROVED");
    assert.equal(result.buyer?.email, "jane@example.com");
    assert.equal(transitionArgs.expectedStatus, "PENDING");
    assert.equal(transitionArgs.nextStatus, "APPROVED");
    assert.equal(transitionArgs.reviewedBy, adminId);

    assert.equal(stubs.audits.length, 1);
    assert.equal(stubs.audits[0].action, "REFUND_APPROVED");
    assert.equal(stubs.audits[0].targetType, "REFUND");
    assert.equal(stubs.audits[0].targetId, refundId);
    assert.equal(stubs.audits[0].requestId, "req-approve");

    const typesByRecipient = Object.fromEntries(
      stubs.notifications.map((n) => [n.recipientUserId, n.type])
    );
    assert.equal(typesByRecipient[buyerId], "REFUND_APPROVED");
    assert.equal(typesByRecipient[sellerId], "REFUND_APPROVED");
    assert.equal(typesByRecipient[otherAdminId], "REFUND_APPROVED");
    // The acting admin is excluded from the admin broadcast.
    assert.equal(typesByRecipient[adminId], undefined);
  } finally {
    refundRepository.findById = origFind;
    refundRepository.transitionStatus = origTransition;
    orderRepository.findById = origOrderFind;
    stubs.restore();
  }
});

test("approveRefundAsAdmin rejects non-pending requests with 409", async () => {
  const origFind = refundRepository.findById;
  try {
    refundRepository.findById = (async () => makeRefund({ status: "APPROVED" })) as any;
    await assert.rejects(
      () => approveRefundAsAdmin({ refundId, actorUserId: adminId }),
      (err: any) => err?.statusCode === 409
    );

    refundRepository.findById = (async () => null) as any;
    await assert.rejects(
      () => approveRefundAsAdmin({ refundId, actorUserId: adminId }),
      (err: any) => err?.statusCode === 404
    );
  } finally {
    refundRepository.findById = origFind;
  }
});

test("approveRefundAsAdmin rejects when the atomic claim is lost to a concurrent request", async () => {
  const origFind = refundRepository.findById;
  const origTransition = refundRepository.transitionStatus;
  let findCalls = 0;
  try {
    refundRepository.findById = (async () => {
      findCalls += 1;
      return makeRefund({ status: findCalls === 1 ? "PENDING" : "REJECTED" });
    }) as any;
    refundRepository.transitionStatus = (async () => null) as any;
    await assert.rejects(
      () => approveRefundAsAdmin({ refundId, actorUserId: adminId }),
      (err: any) => err?.statusCode === 409
    );
  } finally {
    refundRepository.findById = origFind;
    refundRepository.transitionStatus = origTransition;
  }
});

// ---------------------------------------------------------------------------
// rejectRefundAsAdmin
// ---------------------------------------------------------------------------

test("rejectRefundAsAdmin requires a reason and passes it to buyer notification + audit", async () => {
  const origFind = refundRepository.findById;
  const origTransition = refundRepository.transitionStatus;
  const origOrderFind = orderRepository.findById;
  const stubs = stubNotificationsAndAudit([]);

  try {
    await assert.rejects(
      () => rejectRefundAsAdmin({ refundId, actorUserId: adminId, reason: "   " }),
      (err: any) => err?.statusCode === 400
    );
    assert.equal(stubs.audits.length, 0);

    refundRepository.findById = (async () => makeRefund({ status: "PENDING" })) as any;
    refundRepository.transitionStatus = (async (options: any) => {
      assert.equal(options.nextStatus, "REJECTED");
      assert.equal(options.rejectionReason, "Outside refund window");
      return makeRefund({
        status: "REJECTED",
        rejectionReason: "Outside refund window",
        reviewedBy: { toString: () => adminId },
      });
    }) as any;
    orderRepository.findById = (async () => makeOrder()) as any;

    const result = await rejectRefundAsAdmin({
      refundId,
      actorUserId: adminId,
      reason: "Outside refund window",
    });

    assert.equal(result.status, "REJECTED");
    assert.equal(result.rejectionReason, "Outside refund window");
    assert.equal(stubs.audits[0].action, "REFUND_REJECTED");
    assert.equal(stubs.audits[0].reason, "Outside refund window");

    const buyerDraft = stubs.notifications.find((n) => n.recipientUserId === buyerId);
    assert.equal(buyerDraft?.type, "REFUND_REJECTED");
    assert.ok(buyerDraft?.message.includes("Outside refund window"));
  } finally {
    refundRepository.findById = origFind;
    refundRepository.transitionStatus = origTransition;
    orderRepository.findById = origOrderFind;
    stubs.restore();
  }
});

test("rejectRefundAsAdmin rejects non-pending requests with 409", async () => {
  const origFind = refundRepository.findById;
  try {
    refundRepository.findById = (async () => makeRefund({ status: "REJECTED" })) as any;
    await assert.rejects(
      () => rejectRefundAsAdmin({ refundId, actorUserId: adminId, reason: "Nope" }),
      (err: any) => err?.statusCode === 409
    );
  } finally {
    refundRepository.findById = origFind;
  }
});

// ---------------------------------------------------------------------------
// processRefundAsAdmin
// ---------------------------------------------------------------------------

test("processRefundAsAdmin refunds order+payment, records audit and notifies buyer/sellers/other admins", async () => {
  const origRefundFind = refundRepository.findById;
  const origRefundTransition = refundRepository.transitionStatus;
  const origOrderFind = orderRepository.findById;
  const origOrderTransition = orderRepository.transitionPaymentStatus;
  const origPaymentTransition = paymentRepository.transitionStatus;
  const stubs = stubNotificationsAndAudit([adminId, otherAdminId]);
  const orderTransitions: any[] = [];
  const paymentTransitions: any[] = [];

  try {
    refundRepository.findById = (async () => makeRefund({ status: "APPROVED" })) as any;
    refundRepository.transitionStatus = (async (options: any) => {
      assert.equal(options.expectedStatus, "APPROVED");
      assert.equal(options.nextStatus, "PROCESSED");
      assert.equal(options.processedBy, adminId);
      return makeRefund({
        status: "PROCESSED",
        processedBy: { toString: () => adminId },
        processedAt: new Date("2026-04-03T00:00:00.000Z"),
      });
    }) as any;
    orderRepository.findById = (async () => makeOrder({ paymentStatus: "REFUNDED" })) as any;
    orderRepository.transitionPaymentStatus = (async (options: any) => {
      orderTransitions.push(options);
      return makeOrder({ paymentStatus: options.nextStatus });
    }) as any;
    paymentRepository.transitionStatus = (async (options: any) => {
      paymentTransitions.push(options);
      return makePayment({ status: options.nextStatus });
    }) as any;

    const result = await processRefundAsAdmin({ refundId, actorUserId: adminId, requestId: "req-process" });

    assert.equal(result.status, "PROCESSED");
    assert.equal(result.buyer?.id, buyerId);

    assert.equal(orderTransitions.length, 1);
    assert.deepEqual(
      {
        orderId: orderTransitions[0].orderId,
        buyerId: orderTransitions[0].buyerId,
        expectedStatus: orderTransitions[0].expectedStatus,
        nextStatus: orderTransitions[0].nextStatus,
        paymentId: orderTransitions[0].paymentId,
      },
      { orderId, buyerId, expectedStatus: "PAID", nextStatus: "REFUNDED", paymentId }
    );
    assert.equal(paymentTransitions.length, 1);
    assert.deepEqual(
      {
        paymentId: paymentTransitions[0].paymentId,
        expectedStatus: paymentTransitions[0].expectedStatus,
        nextStatus: paymentTransitions[0].nextStatus,
      },
      { paymentId, expectedStatus: "SUCCEEDED", nextStatus: "REFUNDED" }
    );

    assert.equal(stubs.audits.length, 1);
    assert.equal(stubs.audits[0].action, "REFUND_PROCESSED");
    assert.equal(stubs.audits[0].targetType, "REFUND");
    assert.equal(stubs.audits[0].requestId, "req-process");

    const byRecipient = Object.fromEntries(
      stubs.notifications.map((n) => [n.recipientUserId, n.type])
    );
    assert.equal(byRecipient[buyerId], "REFUND_PROCESSED");
    assert.equal(byRecipient[sellerId], "REFUND_PROCESSED");
    assert.equal(byRecipient[otherAdminId], "REFUND_PROCESSED");
    assert.equal(byRecipient[adminId], undefined);
  } finally {
    refundRepository.findById = origRefundFind;
    refundRepository.transitionStatus = origRefundTransition;
    orderRepository.findById = origOrderFind;
    orderRepository.transitionPaymentStatus = origOrderTransition;
    paymentRepository.transitionStatus = origPaymentTransition;
    stubs.restore();
  }
});

test("processRefundAsAdmin only accepts APPROVED requests", async () => {
  const origFind = refundRepository.findById;
  try {
    for (const status of ["PENDING", "REJECTED", "PROCESSED"] as const) {
      refundRepository.findById = (async () => makeRefund({ status })) as any;
      await assert.rejects(
        () => processRefundAsAdmin({ refundId, actorUserId: adminId }),
        (err: any) => err?.statusCode === 409
      );
    }
  } finally {
    refundRepository.findById = origFind;
  }
});

test("processRefundAsAdmin compensates order and releases claim when payment update fails", async () => {
  const origRefundFind = refundRepository.findById;
  const origRefundTransition = refundRepository.transitionStatus;
  const origRefundRevert = refundRepository.revertProcessedToApproved;
  const origOrderFind = orderRepository.findById;
  const origOrderTransition = orderRepository.transitionPaymentStatus;
  const origPaymentTransition = paymentRepository.transitionStatus;
  const origPaymentFind = paymentRepository.findById;
  const stubs = stubNotificationsAndAudit([otherAdminId]);
  const orderTransitions: any[] = [];
  const paymentTransitions: any[] = [];
  let reverted: any = null;

  try {
    refundRepository.findById = (async () => makeRefund({ status: "APPROVED" })) as any;
    refundRepository.transitionStatus = (async () => makeRefund({ status: "PROCESSED" })) as any;
    refundRepository.revertProcessedToApproved = (async (options: any) => {
      reverted = options;
      return makeRefund({ status: "APPROVED" });
    }) as any;

    orderRepository.findById = (async () => makeOrder({ paymentStatus: "PAID" })) as any;
    orderRepository.transitionPaymentStatus = (async (options: any) => {
      orderTransitions.push(options);
      return makeOrder({ paymentStatus: options.nextStatus });
    }) as any;

    paymentRepository.transitionStatus = (async (options: any) => {
      paymentTransitions.push(options);
      // First call is the forward SUCCEEDED -> REFUNDED transition, which loses a race.
      if (options.nextStatus === "REFUNDED") return null;
      return makePayment({ status: options.nextStatus });
    }) as any;
    paymentRepository.findById = (async () => makePayment({ status: "FAILED" })) as any;

    await assert.rejects(
      () => processRefundAsAdmin({ refundId, actorUserId: adminId }),
      (err: any) => err?.statusCode === 409
    );

    // Forward order transition, then compensation REFUNDED -> PAID.
    assert.equal(orderTransitions.length, 2);
    assert.equal(orderTransitions[0].nextStatus, "REFUNDED");
    assert.equal(orderTransitions[1].expectedStatus, "REFUNDED");
    assert.equal(orderTransitions[1].nextStatus, "PAID");
    // Payment was never changed by this attempt, so no payment compensation happened.
    assert.equal(paymentTransitions.length, 1);
    // Claim released back to APPROVED by the same actor.
    assert.deepEqual(reverted, { refundId, processedBy: adminId });
    // No audit or notification on failure.
    assert.equal(stubs.audits.length, 0);
    assert.equal(stubs.notifications.length, 0);
  } finally {
    refundRepository.findById = origRefundFind;
    refundRepository.transitionStatus = origRefundTransition;
    refundRepository.revertProcessedToApproved = origRefundRevert;
    orderRepository.findById = origOrderFind;
    orderRepository.transitionPaymentStatus = origOrderTransition;
    paymentRepository.transitionStatus = origPaymentTransition;
    paymentRepository.findById = origPaymentFind;
    stubs.restore();
  }
});

test("processRefundAsAdmin loses claim atomically to a concurrent admin and does not touch order/payment", async () => {
  const origFind = refundRepository.findById;
  const origTransition = refundRepository.transitionStatus;
  const origOrderTransition = orderRepository.transitionPaymentStatus;
  const origPaymentTransition = paymentRepository.transitionStatus;
  let touched = false;
  let findCalls = 0;

  try {
    refundRepository.findById = (async () => {
      findCalls += 1;
      return makeRefund({ status: findCalls === 1 ? "APPROVED" : "PROCESSED" });
    }) as any;
    refundRepository.transitionStatus = (async () => null) as any;
    orderRepository.transitionPaymentStatus = (async () => {
      touched = true;
      return null;
    }) as any;
    paymentRepository.transitionStatus = (async () => {
      touched = true;
      return null;
    }) as any;

    await assert.rejects(
      () => processRefundAsAdmin({ refundId, actorUserId: adminId }),
      (err: any) => err?.statusCode === 409
    );
    assert.equal(touched, false);
  } finally {
    refundRepository.findById = origFind;
    refundRepository.transitionStatus = origTransition;
    orderRepository.transitionPaymentStatus = origOrderTransition;
    paymentRepository.transitionStatus = origPaymentTransition;
  }
});
