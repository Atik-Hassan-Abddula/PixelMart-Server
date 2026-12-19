import type { RequestHandler } from "express";
import { sendResponse } from "../../../utils/api-response.js";
import { getSellerAnalytics, getSellerEarnings } from "../services/seller-finance.service.js";
import { parseSellerAnalyticsQuery } from "../../orders/validations/seller-order.validation.js";

export const getSellerEarningsController: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }
    const data = await getSellerEarnings(req.user.id);
    return sendResponse(res, 200, { success: true, message: "Seller earnings retrieved successfully.", data });
  } catch (error) {
    next(error);
  }
};

export const getSellerAnalyticsController: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }
    const parsed = parseSellerAnalyticsQuery(req.query as Record<string, unknown>);
    if (!parsed.success) {
      return res.status(400).json({ success: false, message: "Invalid query parameters.", errors: parsed.errors });
    }
    const data = await getSellerAnalytics(req.user.id, parsed.data);
    return sendResponse(res, 200, { success: true, message: "Seller analytics retrieved successfully.", data });
  } catch (error) {
    next(error);
  }
};
