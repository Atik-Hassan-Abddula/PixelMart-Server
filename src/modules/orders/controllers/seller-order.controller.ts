import type { RequestHandler } from "express";
import { sendResponse } from "../../../utils/api-response.js";
import { getSellerCustomerSummary, getSellerOrderDetail, listSellerOrders } from "../services/seller-order.service.js";
import { parseSellerOrderListQuery } from "../validations/seller-order.validation.js";

export const listSellerOrdersController: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }

    const parsed = parseSellerOrderListQuery(req.query as Record<string, unknown>);
    if (!parsed.success) {
      return res.status(400).json({ success: false, message: "Invalid query parameters.", errors: parsed.errors });
    }

    const data = await listSellerOrders(req.user.id, parsed.data);
    return sendResponse(res, 200, {
      success: true,
      message: "Seller orders retrieved successfully.",
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const getSellerOrderDetailController: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }
    const data = await getSellerOrderDetail(req.user.id, String(req.params.orderId ?? ""));
    return sendResponse(res, 200, {
      success: true,
      message: "Seller order detail retrieved successfully.",
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const getSellerCustomerSummaryController: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }
    const data = await getSellerCustomerSummary(req.user.id);
    return sendResponse(res, 200, {
      success: true,
      message: "Seller customer summary retrieved successfully.",
      data,
    });
  } catch (error) {
    next(error);
  }
};
