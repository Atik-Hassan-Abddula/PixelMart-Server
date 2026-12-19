import type { RequestHandler } from "express";
import { sendResponse } from "../../../utils/api-response.js";
import { orderRepository } from "../repositories/order.repository.js";
import type { OrderPaymentStatus } from "../types/order-status.js";

const ALLOWED: OrderPaymentStatus[] = ["PENDING_PAYMENT", "PAID", "FAILED", "CANCELLED", "REFUNDED"];

export const listOrdersAdminController: RequestHandler = async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 20) || 20));
    const statusRaw = typeof req.query.paymentStatus === "string" ? req.query.paymentStatus : undefined;
    const paymentStatus = ALLOWED.includes(statusRaw as OrderPaymentStatus) ? (statusRaw as OrderPaymentStatus) : undefined;
    const { orders, total } = await orderRepository.findAdminPaginated({ page, limit, paymentStatus });
    return sendResponse(res, 200, {
      success: true,
      message: "Orders retrieved successfully.",
      data: {
        orders: orders.map((o: any) => ({
          id: String(o._id),
          buyerId: String(o.buyerId),
          total: o.total,
          currency: o.currency,
          paymentStatus: o.paymentStatus,
          paymentId: o.paymentId ? String(o.paymentId) : null,
          createdAt: o.createdAt ?? null,
          paidAt: o.paidAt ?? null,
          itemCount: Array.isArray(o.items) ? o.items.length : 0,
        })),
        total,
        currentPage: page,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        pageSize: limit,
      },
    });
  } catch (error) { next(error); }
};
