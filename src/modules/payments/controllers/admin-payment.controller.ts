import type { RequestHandler } from "express";
import { sendResponse } from "../../../utils/api-response.js";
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
    const { payments, total } = await paymentRepository.findAdminPaginated({ page, limit, status });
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
