import mongoose from "mongoose";
import { refundRepository } from "../repositories/refund.repository.js";
import { orderRepository } from "../../orders/repositories/order.repository.js";
import { paymentRepository } from "../../payments/repositories/payment.repository.js";
import { userRepository } from "../../users/repositories/user.repository.js";
import { recordAdminAudit } from "../../admin-audit/services/admin-audit.service.js";
import { safeNotify } from "../../notifications/services/notification.service.js";
import {
  notifyRefundRequested,
  notifyRefundStatusChanged,
  type OrderItemLike,
} from "../../notifications/services/notification.events.js";
import { isRefundStatus, type RefundStatus } from "../types/refund.types.js";

function createHttpError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

interface SafeUserInfo {
  id: string;
  name: string;
  email: string;
}

interface RefundRecord {
  _id: { toString(): string };
  orderId: { toString(): string };
  buyerId: { toString(): string };
  paymentId: { toString(): string };
  amount: number;
  currency: string;
  reason: string;
  status: unknown;
  reviewedBy?: { toString(): string } | null;
  reviewedAt?: Date | null;
  rejectionReason?: string | null;
  processedBy?: { toString(): string } | null;
  processedAt?: Date | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
}

export interface RefundRequestDto {
  id: string;
  orderId: string;
  buyerId: string;
  paymentId: string;
  amount: number;
  currency: string;
  reason: string;
  status: RefundStatus;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  rejectionReason: string | null;
  processedBy: string | null;
  processedAt: Date | null;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface AdminRefundRequestDto extends RefundRequestDto {
  buyer: SafeUserInfo | null;
}

function toDto(record: RefundRecord): RefundRequestDto {
  if (!isRefundStatus(record.status)) {
    throw new Error("Invalid refund status.");
  }
  return {
    id: record._id.toString(),
    orderId: record.orderId.toString(),
    buyerId: record.buyerId.toString(),
    paymentId: record.paymentId.toString(),
    amount: record.amount,
    currency: record.currency,
    reason: record.reason,
    status: record.status,
    reviewedBy: record.reviewedBy ? record.reviewedBy.toString() : null,
    reviewedAt: record.reviewedAt ?? null,
    rejectionReason: record.rejectionReason ?? null,
    processedBy: record.processedBy ? record.processedBy.toString() : null,
    processedAt: record.processedAt ?? null,
    createdAt: record.createdAt ?? null,
    updatedAt: record.updatedAt ?? null,
  };
}

function assertObjectId(value: string, message: string): void {
  if (!mongoose.isValidObjectId(value)) {
    throw createHttpError(message, 400);
  }
}

async function getSafeUsersByIds(userIds: string[]): Promise<Map<string, SafeUserInfo>> {
  const validIds = [...new Set(userIds.filter((id) => mongoose.isValidObjectId(id)))];
  if (validIds.length === 0) return new Map();
  const users = await userRepository.findUsersByIds(validIds);
  const map = new Map<string, SafeUserInfo>();
  for (const user of users) {
    const id = user._id.toString();
    map.set(id, { id, name: user.name, email: user.email });
  }
  return map;
}

async function toAdminDtos(records: RefundRecord[]): Promise<AdminRefundRequestDto[]> {
  const usersById = await getSafeUsersByIds(records.map((r) => r.buyerId.toString()));
  return records.map((record) => {
    const base = toDto(record);
    return {
      ...base,
      buyer: usersById.get(base.buyerId) ?? null,
    };
  });
}

async function toAdminDto(record: RefundRecord): Promise<AdminRefundRequestDto> {
  const [dto] = await toAdminDtos([record]);
  if (!dto) throw new Error("Failed to serialize refund request.");
  return dto;
}

async function getOrderItems(orderId: string): Promise<OrderItemLike[]> {
  const order = await orderRepository.findById(orderId);
  if (!order) return [];
  return (order.items ?? []) as unknown as OrderItemLike[];
}

export async function createRefundRequest(
  buyerId: string,
  input: { orderId: string; reason: string }
): Promise<RefundRequestDto> {
  if (!mongoose.isValidObjectId(buyerId)) {
    throw createHttpError("Authentication required.", 401);
  }
  if (!mongoose.isValidObjectId(input.orderId)) {
    throw createHttpError("Invalid order ID.", 400);
  }

  const reason = input.reason.trim();
  if (!reason) throw createHttpError("Refund reason is required.", 400);
  if (reason.length > 500) {
    throw createHttpError("Refund reason cannot exceed 500 characters.", 400);
  }

  const order = await orderRepository.findByIdAndBuyerId(input.orderId, buyerId);
  if (!order) {
    throw createHttpError("Order not found.", 404);
  }
  if (order.paymentStatus !== "PAID") {
    throw createHttpError("Only paid orders are eligible for a refund request.", 409);
  }
  if (!order.paymentId) {
    throw createHttpError("This order payment is not eligible for a refund request.", 409);
  }

  const payment = await paymentRepository.findById(order.paymentId.toString());
  if (
    !payment ||
    payment.status !== "SUCCEEDED" ||
    payment.orderId.toString() !== order._id.toString() ||
    payment.buyerId.toString() !== buyerId
  ) {
    throw createHttpError("This order payment is not eligible for a refund request.", 409);
  }

  const openRequest = await refundRepository.findOpenByOrderId(order._id.toString());
  if (openRequest) {
    throw createHttpError("A refund request is already open for this order.", 409);
  }

  let created: RefundRecord;
  try {
    created = (await refundRepository.create({
      orderId: order._id.toString(),
      buyerId,
      paymentId: order.paymentId.toString(),
      amount: order.total,
      currency: order.currency,
      reason,
    })) as unknown as RefundRecord;
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw createHttpError("A refund request is already open for this order.", 409);
    }
    throw error;
  }

  await safeNotify("refund requested notifications", () =>
    notifyRefundRequested({
      refundId: created._id.toString(),
      orderId: order._id.toString(),
      buyerId,
      items: (order.items ?? []) as unknown as OrderItemLike[],
    })
  );

  return toDto(created);
}

export async function listMyRefundRequests(
  buyerId: string,
  filters: { page?: number | undefined; limit?: number | undefined }
) {
  if (!mongoose.isValidObjectId(buyerId)) {
    throw createHttpError("Authentication required.", 401);
  }
  const result = await refundRepository.listByBuyerPaginated({
    buyerId,
    page: filters.page,
    limit: filters.limit,
  });
  return {
    ...result,
    items: (result.items as unknown as RefundRecord[]).map(toDto),
  };
}

export async function listAdminRefundRequests(filters: {
  status?: RefundStatus | undefined;
  page?: number | undefined;
  limit?: number | undefined;
}) {
  const result = await refundRepository.listAdminPaginated({
    status: filters.status,
    page: filters.page,
    limit: filters.limit,
  });
  return {
    ...result,
    items: await toAdminDtos(result.items as unknown as RefundRecord[]),
  };
}

export async function approveRefundAsAdmin(input: {
  refundId: string;
  actorUserId: string;
  requestId?: string | null;
}): Promise<AdminRefundRequestDto> {
  assertObjectId(input.refundId, "Invalid refund ID.");

  const existing = (await refundRepository.findById(input.refundId)) as RefundRecord | null;
  if (!existing) {
    throw createHttpError("Refund request not found.", 404);
  }
  if (!isRefundStatus(existing.status) || existing.status !== "PENDING") {
    throw createHttpError("Only pending refund requests can be approved.", 409);
  }

  const reviewedAt = new Date();
  const updated = (await refundRepository.transitionStatus({
    refundId: input.refundId,
    expectedStatus: "PENDING",
    nextStatus: "APPROVED",
    reviewedBy: input.actorUserId,
    reviewedAt,
    rejectionReason: null,
  })) as RefundRecord | null;

  if (!updated) {
    const current = (await refundRepository.findById(input.refundId)) as RefundRecord | null;
    if (!current) throw createHttpError("Refund request not found.", 404);
    throw createHttpError("Only pending refund requests can be approved.", 409);
  }

  await recordAdminAudit({
    actorUserId: input.actorUserId,
    action: "REFUND_APPROVED",
    targetType: "REFUND",
    targetId: input.refundId,
    summary: {
      before: { status: "PENDING" },
      after: { status: "APPROVED" },
    },
    requestId: input.requestId ?? null,
  });

  await safeNotify("refund approved notifications", async () => {
    const orderId = existing.orderId.toString();
    await notifyRefundStatusChanged({
      refundId: input.refundId,
      orderId,
      buyerId: existing.buyerId.toString(),
      items: await getOrderItems(orderId),
      status: "APPROVED",
      actorAdminId: input.actorUserId,
    });
  });

  return toAdminDto(updated);
}

export async function rejectRefundAsAdmin(input: {
  refundId: string;
  actorUserId: string;
  reason: string;
  requestId?: string | null;
}): Promise<AdminRefundRequestDto> {
  assertObjectId(input.refundId, "Invalid refund ID.");

  const reason = input.reason.trim();
  if (!reason) throw createHttpError("Rejection reason is required.", 400);
  if (reason.length > 500) {
    throw createHttpError("Rejection reason cannot exceed 500 characters.", 400);
  }

  const existing = (await refundRepository.findById(input.refundId)) as RefundRecord | null;
  if (!existing) {
    throw createHttpError("Refund request not found.", 404);
  }
  if (!isRefundStatus(existing.status) || existing.status !== "PENDING") {
    throw createHttpError("Only pending refund requests can be rejected.", 409);
  }

  const reviewedAt = new Date();
  const updated = (await refundRepository.transitionStatus({
    refundId: input.refundId,
    expectedStatus: "PENDING",
    nextStatus: "REJECTED",
    reviewedBy: input.actorUserId,
    reviewedAt,
    rejectionReason: reason,
  })) as RefundRecord | null;

  if (!updated) {
    const current = (await refundRepository.findById(input.refundId)) as RefundRecord | null;
    if (!current) throw createHttpError("Refund request not found.", 404);
    throw createHttpError("Only pending refund requests can be rejected.", 409);
  }

  await recordAdminAudit({
    actorUserId: input.actorUserId,
    action: "REFUND_REJECTED",
    targetType: "REFUND",
    targetId: input.refundId,
    summary: {
      before: { status: "PENDING" },
      after: { status: "REJECTED" },
    },
    reason,
    requestId: input.requestId ?? null,
  });

  await safeNotify("refund rejected notifications", async () => {
    const orderId = existing.orderId.toString();
    await notifyRefundStatusChanged({
      refundId: input.refundId,
      orderId,
      buyerId: existing.buyerId.toString(),
      items: await getOrderItems(orderId),
      status: "REJECTED",
      actorAdminId: input.actorUserId,
      rejectionReason: reason,
    });
  });

  return toAdminDto(updated);
}

export async function processRefundAsAdmin(input: {
  refundId: string;
  actorUserId: string;
  requestId?: string | null;
}): Promise<AdminRefundRequestDto> {
  assertObjectId(input.refundId, "Invalid refund ID.");

  const existing = (await refundRepository.findById(input.refundId)) as RefundRecord | null;
  if (!existing) {
    throw createHttpError("Refund request not found.", 404);
  }
  if (!isRefundStatus(existing.status) || existing.status !== "APPROVED") {
    throw createHttpError("Only approved refund requests can be processed.", 409);
  }

  const orderId = existing.orderId.toString();
  const buyerId = existing.buyerId.toString();
  const paymentId = existing.paymentId.toString();

  // Claim the APPROVED -> PROCESSED transition atomically so only one admin can process.
  const claimed = (await refundRepository.transitionStatus({
    refundId: input.refundId,
    expectedStatus: "APPROVED",
    nextStatus: "PROCESSED",
    processedBy: input.actorUserId,
    processedAt: new Date(),
  })) as RefundRecord | null;

  if (!claimed) {
    const current = (await refundRepository.findById(input.refundId)) as RefundRecord | null;
    if (!current) throw createHttpError("Refund request not found.", 404);
    throw createHttpError("Only approved refund requests can be processed.", 409);
  }

  // NOTE: This workflow updates internal order/payment records only. It does not call
  // the Stripe refund API; actual funds movement must be handled operationally.
  let orderRefundedByThisAttempt = false;
  let paymentRefundedByThisAttempt = false;

  try {
    const refundedOrder = await orderRepository.transitionPaymentStatus({
      orderId,
      buyerId,
      expectedStatus: "PAID",
      nextStatus: "REFUNDED",
      paymentId,
    });
    if (refundedOrder) {
      orderRefundedByThisAttempt = true;
    } else {
      const latestOrder = await orderRepository.findById(orderId);
      if (!latestOrder || latestOrder.paymentStatus !== "REFUNDED") {
        throw createHttpError("Order is no longer eligible for a refund.", 409);
      }
    }

    const refundedPayment = await paymentRepository.transitionStatus({
      paymentId,
      expectedStatus: "SUCCEEDED",
      nextStatus: "REFUNDED",
    });
    if (refundedPayment) {
      paymentRefundedByThisAttempt = true;
    } else {
      const latestPayment = await paymentRepository.findById(paymentId);
      if (!latestPayment || latestPayment.status !== "REFUNDED") {
        throw createHttpError("Order payment is no longer eligible for a refund.", 409);
      }
    }
  } catch (error) {
    // Best-effort compensation: revert only transitions applied by this attempt, then
    // release the PROCESSED claim so a retry can recover cleanly.
    try {
      if (paymentRefundedByThisAttempt) {
        const revertedPayment = await paymentRepository.transitionStatus({
          paymentId,
          expectedStatus: "REFUNDED",
          nextStatus: "SUCCEEDED",
        });
        if (!revertedPayment) {
          const latestPayment = await paymentRepository.findById(paymentId);
          if (latestPayment?.status !== "SUCCEEDED") {
            throw new Error("Payment status could not be reverted.");
          }
        }
      }
      if (orderRefundedByThisAttempt) {
        const revertedOrder = await orderRepository.transitionPaymentStatus({
          orderId,
          buyerId,
          expectedStatus: "REFUNDED",
          nextStatus: "PAID",
        });
        if (!revertedOrder) {
          const latestOrder = await orderRepository.findById(orderId);
          if (latestOrder?.paymentStatus !== "PAID") {
            throw new Error("Order status could not be reverted.");
          }
        }
      }
    } catch (compensationError) {
      console.error(
        "Refund processing failed and compensation could not fully revert order/payment state; manual reconciliation may be required.",
        { refundId: input.refundId, orderId, error: compensationError }
      );
    }

    try {
      const released = await refundRepository.revertProcessedToApproved({
        refundId: input.refundId,
        processedBy: input.actorUserId,
      });
      if (!released) {
        console.error(
          "Refund processing claim could not be released after failure; manual reconciliation may be required.",
          { refundId: input.refundId, orderId }
        );
      }
    } catch (releaseError) {
      console.error("Failed to release refund processing claim after failure.", {
        refundId: input.refundId,
        orderId,
        error: releaseError,
      });
    }

    throw error;
  }

  await recordAdminAudit({
    actorUserId: input.actorUserId,
    action: "REFUND_PROCESSED",
    targetType: "REFUND",
    targetId: input.refundId,
    summary: {
      before: { status: "APPROVED", orderPaymentStatus: "PAID" },
      after: { status: "PROCESSED", orderPaymentStatus: "REFUNDED" },
    },
    requestId: input.requestId ?? null,
  });

  await safeNotify("refund processed notifications", async () => {
    await notifyRefundStatusChanged({
      refundId: input.refundId,
      orderId,
      buyerId,
      items: await getOrderItems(orderId),
      status: "PROCESSED",
      actorAdminId: input.actorUserId,
    });
  });

  return toAdminDto(claimed);
}
