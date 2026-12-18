import type { RequestHandler } from "express";
import { sendResponse } from "../../../utils/api-response.js";
import { getAdminDashboard, getBuyerDashboard, getSellerDashboard } from "../services/dashboard.service.js";

export const getAdminDashboardController: RequestHandler = async (_req, res, next) => {
  try {
    const data = await getAdminDashboard();
    return sendResponse(res, 200, { success: true, message: "Admin dashboard retrieved successfully.", data });
  } catch (error) { next(error); }
};

export const getSellerDashboardController: RequestHandler = async (req, res, next) => {
  try {
    const sellerId = String((req as any).user?.id ?? "");
    const data = await getSellerDashboard(sellerId);
    return sendResponse(res, 200, { success: true, message: "Seller dashboard retrieved successfully.", data });
  } catch (error) { next(error); }
};

export const getBuyerDashboardController: RequestHandler = async (req, res, next) => {
  try {
    const buyerId = String((req as any).user?.id ?? "");
    const data = await getBuyerDashboard(buyerId);
    return sendResponse(res, 200, { success: true, message: "Buyer dashboard retrieved successfully.", data });
  } catch (error) { next(error); }
};
