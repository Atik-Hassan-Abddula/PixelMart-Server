import mongoose from "mongoose";
import { RefundRequest } from "../models/refund-request.model.js";
import type { RefundStatus } from "../types/refund.types.js";

function isValidObjectId(id: string | null | undefined): id is string {
  return typeof id === "string" && mongoose.isValidObjectId(id);
}

export interface RefundCreateData {
  orderId: string;
  buyerId: string;
  paymentId: string;
  amount: number;
  currency: string;
  reason: string;
}

export interface RefundListFilter {
  page?: number | undefined;
  limit?: number | undefined;
  status?: RefundStatus | undefined;
}

function normalizeListOptions(filters: RefundListFilter, maxLimit = 100) {
  const page =
    Number.isInteger(filters.page) && (filters.page ?? 0) > 0 ? (filters.page as number) : 1;
  const limit =
    Number.isInteger(filters.limit) && (filters.limit ?? 0) > 0
      ? Math.min(filters.limit as number, maxLimit)
      : 20;
  return { page, limit, skip: (page - 1) * limit };
}

export const refundRepository = {
  async create(data: RefundCreateData) {
    return RefundRequest.create({
      orderId: data.orderId,
      buyerId: data.buyerId,
      paymentId: data.paymentId,
      amount: data.amount,
      currency: data.currency,
      reason: data.reason,
      status: "PENDING",
      isOpen: true,
      reviewedBy: null,
      reviewedAt: null,
      rejectionReason: null,
      processedBy: null,
      processedAt: null,
    });
  },

  async findById(refundId: string) {
    if (!isValidObjectId(refundId)) return null;
    return RefundRequest.findById(refundId);
  },

  async findOpenByOrderId(orderId: string) {
    if (!isValidObjectId(orderId)) return null;
    return RefundRequest.findOne({ orderId, isOpen: true }).lean();
  },

  async listByBuyerPaginated(options: {
    buyerId: string;
    page?: number | undefined;
    limit?: number | undefined;
  }) {
    const { page, limit, skip } = normalizeListOptions(options, 50);
    if (!isValidObjectId(options.buyerId)) {
      return { items: [], total: 0, page, limit, totalPages: 0 };
    }
    const filter = { buyerId: options.buyerId };
    const [items, total] = await Promise.all([
      RefundRequest.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      RefundRequest.countDocuments(filter),
    ]);
    return {
      items,
      total,
      page,
      limit,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    };
  },

  async listAdminPaginated(filters: RefundListFilter = {}) {
    const { page, limit, skip } = normalizeListOptions(filters, 100);
    const filter: Record<string, unknown> = {};
    if (filters.status) filter.status = filters.status;
    const [items, total] = await Promise.all([
      RefundRequest.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      RefundRequest.countDocuments(filter),
    ]);
    return {
      items,
      total,
      page,
      limit,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    };
  },

  async transitionStatus(options: {
    refundId: string;
    expectedStatus: RefundStatus;
    nextStatus: RefundStatus;
    reviewedBy?: string | null;
    reviewedAt?: Date | null;
    rejectionReason?: string | null;
    processedBy?: string | null;
    processedAt?: Date | null;
  }) {
    if (!isValidObjectId(options.refundId)) return null;

    const update: Record<string, unknown> = {
      status: options.nextStatus,
      // Any transition out of PENDING closes the request for the open-order unique index.
      isOpen: options.nextStatus === "PENDING",
    };
    if (options.reviewedBy !== undefined) update.reviewedBy = options.reviewedBy;
    if (options.reviewedAt !== undefined) update.reviewedAt = options.reviewedAt;
    if (options.rejectionReason !== undefined) update.rejectionReason = options.rejectionReason;
    if (options.processedBy !== undefined) update.processedBy = options.processedBy;
    if (options.processedAt !== undefined) update.processedAt = options.processedAt;

    return RefundRequest.findOneAndUpdate(
      { _id: options.refundId, status: options.expectedStatus },
      { $set: update },
      { new: true, runValidators: true }
    );
  },

  /**
   * Compensation used only when a PROCESSED claim fails while updating the order/payment.
   * Scoped to the exact admin who claimed it so a concurrent retry is never reverted.
   */
  async revertProcessedToApproved(options: { refundId: string; processedBy: string }) {
    if (!isValidObjectId(options.refundId) || !isValidObjectId(options.processedBy)) return null;
    return RefundRequest.findOneAndUpdate(
      { _id: options.refundId, status: "PROCESSED", processedBy: options.processedBy },
      { $set: { status: "APPROVED", isOpen: false, processedBy: null, processedAt: null } },
      { new: true, runValidators: true }
    );
  },
};
