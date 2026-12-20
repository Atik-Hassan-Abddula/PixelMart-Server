import type { RequestHandler } from "express";
import mongoose from "mongoose";
import { sendResponse } from "../../../utils/api-response.js";
import { parseDateRange } from "../../../utils/date-range.js";
import { orderRepository } from "../repositories/order.repository.js";
import { userRepository } from "../../users/repositories/user.repository.js";
import type { OrderPaymentStatus } from "../types/order-status.js";

const ALLOWED: OrderPaymentStatus[] = ["PENDING_PAYMENT", "PAID", "FAILED", "CANCELLED", "REFUNDED"];

export const listOrdersAdminController: RequestHandler = async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 20) || 20));

    const statusRaw = typeof req.query.paymentStatus === "string" ? req.query.paymentStatus : undefined;
    const paymentStatus = ALLOWED.includes(statusRaw as OrderPaymentStatus) ? (statusRaw as OrderPaymentStatus) : undefined;

    const searchRaw = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const search = searchRaw.slice(0, 200);

    const dateRange = parseDateRange(req.query.from, req.query.to);
    if ("error" in dateRange) {
      return res.status(400).json({ success: false, message: dateRange.error });
    }
    const { from, to } = dateRange;

    let buyerIds: string[] | undefined;
    let orderId: string | undefined;
    if (search) {
      if (mongoose.isValidObjectId(search)) {
        orderId = search;
      } else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(search)) {
        buyerIds = await userRepository.findIdsByExactEmail(search);
        if (buyerIds.length === 0) {
          return sendResponse(res, 200, {
            success: true,
            message: "Orders retrieved successfully.",
            data: { orders: [], total: 0, currentPage: page, totalPages: 1, pageSize: limit },
          });
        }
      } else {
        return sendResponse(res, 200, {
          success: true,
          message: "Orders retrieved successfully.",
          data: { orders: [], total: 0, currentPage: page, totalPages: 1, pageSize: limit },
        });
      }
    }

    const { orders, total } = await orderRepository.findAdminPaginated({
      page,
      limit,
      ...(paymentStatus ? { paymentStatus } : {}),
      ...(orderId ? { orderId } : {}),
      ...(buyerIds ? { buyerIds } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    });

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
