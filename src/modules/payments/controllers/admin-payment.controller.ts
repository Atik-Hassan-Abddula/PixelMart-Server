import type { RequestHandler } from "express";
import mongoose from "mongoose";
import { sendResponse } from "../../../utils/api-response.js";
import { parseDateRange } from "../../../utils/date-range.js";
import { paymentRepository } from "../repositories/payment.repository.js";
import type { PaymentStatus } from "../types/payment-status.js";

const ALLOWED: PaymentStatus[] = ["INITIATED", "PENDING", "SUCCEEDED", "FAILED", "CANCELLED", "EXPIRED", "REFUNDED"];

export interface AdminPaymentListItemDto {
  id: string;
  orderId: string;
  buyerId: string;
  provider: string;
  amount: number;
  currency: string;
  status: string;
  verifiedAt: Date | string | null;
  paidAt: Date | string | null;
  createdAt: Date | string | null;
}

// Pure DTO mapper: intentionally excludes Stripe/provider secret identifiers.
export function toAdminPaymentListItemDto(payment: any): AdminPaymentListItemDto {
  return {
    id: String(payment._id),
    orderId: String(payment.orderId),
    buyerId: String(payment.buyerId),
    provider: payment.provider,
    amount: payment.amount,
    currency: payment.currency,
    status: payment.status,
    verifiedAt: payment.verifiedAt ?? null,
    paidAt: payment.paidAt ?? null,
    createdAt: payment.createdAt ?? null,
  };
}

export const listPaymentsAdminController: RequestHandler = async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 20) || 20));
    const statusRaw = typeof req.query.status === "string" ? req.query.status : undefined;
    const status = ALLOWED.includes(statusRaw as PaymentStatus) ? (statusRaw as PaymentStatus) : undefined;

    const dateRange = parseDateRange(req.query.from, req.query.to);
    if ("error" in dateRange) {
      return res.status(400).json({ success: false, message: dateRange.error });
    }
    const { from, to } = dateRange;

    const { payments, total } = await paymentRepository.findAdminPaginated({
      page,
      limit,
      ...(status ? { status } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    });
    return sendResponse(res, 200, {
      success: true,
      message: "Payments retrieved successfully.",
      data: {
        payments: payments.map(toAdminPaymentListItemDto),
        total,
        currentPage: page,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        pageSize: limit,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getPaymentAdminByIdController: RequestHandler = async (req, res, next) => {
  try {
    const id = String(req.params.id ?? "");
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid payment ID." });
    }
    const payment = await paymentRepository.findById(id);
    if (!payment) {
      return res.status(404).json({ success: false, message: "Payment not found." });
    }
    return sendResponse(res, 200, {
      success: true,
      message: "Payment retrieved successfully.",
      data: toAdminPaymentListItemDto(payment),
    });
  } catch (error) {
    next(error);
  }
};
