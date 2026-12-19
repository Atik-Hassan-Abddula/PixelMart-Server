import type { RequestHandler } from "express";
import { sendResponse } from "../../../utils/api-response.js";
import { paymentRepository } from "../repositories/payment.repository.js";
import type { PaymentStatus } from "../types/payment-status.js";

const ALLOWED: PaymentStatus[] = ["INITIATED","PENDING","SUCCEEDED","FAILED","CANCELLED","EXPIRED","REFUNDED"];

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
        payments: payments.map((p: any) => ({
          id: String(p._id),
          orderId: String(p.orderId),
          buyerId: String(p.buyerId),
          provider: p.provider,
          amount: p.amount,
          currency: p.currency,
          status: p.status,
          stripeCheckoutSessionId: p.stripeCheckoutSessionId ?? null,
          stripePaymentIntentId: p.stripePaymentIntentId ?? null,
          verifiedAt: p.verifiedAt ?? null,
          paidAt: p.paidAt ?? null,
          createdAt: p.createdAt ?? null,
        })),
        total,
        currentPage: page,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        pageSize: limit,
      },
    });
  } catch (error) { next(error); }
};
