import type { RequestHandler } from "express";
import { sendResponse } from "../../../utils/api-response.js";
import { listMyOrders } from "../services/buyer-order.service.js";
import { z } from "zod";

const querySchema = z.object({
  page: z.coerce.number().int().positive().max(10000).default(1),
  limit: z.coerce.number().int().positive().max(100).default(10),
  paymentStatus: z.enum(["PENDING_PAYMENT", "PAID", "FAILED", "CANCELLED", "REFUNDED"]).optional(),
}).strict();

export const listMyOrdersController: RequestHandler = async (req, res, next) => {
  try {
    const query = querySchema.parse(req.query);
    const buyerId = String((req as any).user?.id ?? "");
    const result = await listMyOrders(buyerId, {
      page: query.page,
      limit: query.limit,
      ...(query.paymentStatus ? { paymentStatus: query.paymentStatus } : {}),
    });
    return sendResponse(res, 200, {
      success: true,
      message: "Orders retrieved successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
