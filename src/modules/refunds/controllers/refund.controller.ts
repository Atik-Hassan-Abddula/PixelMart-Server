import type { RequestHandler } from "express";
import mongoose from "mongoose";
import { sendResponse } from "../../../utils/api-response.js";
import {
  approveRefundAsAdmin,
  createRefundRequest,
  listAdminRefundRequests,
  listMyRefundRequests,
  processRefundAsAdmin,
  rejectRefundAsAdmin,
} from "../services/refund.service.js";
import {
  adminRefundListQuerySchema,
  createRefundRequestSchema,
  refundListQuerySchema,
  rejectRefundSchema,
} from "../validations/refund.validation.js";

function getValidObjectId(value: unknown): string | null {
  if (typeof value !== "string" || !mongoose.isValidObjectId(value)) return null;
  return value;
}

function getRequestId(req: { headers: Record<string, unknown> }): string | null {
  const header = req.headers["x-request-id"];
  return typeof header === "string" ? header : null;
}

function validationError(res: any, error: { issues: Array<{ path: PropertyKey[]; message: string }> }) {
  return res.status(400).json({
    success: false,
    message: "Request validation failed.",
    errors: error.issues.map((issue) => ({
      field: issue.path.join(".") || "body",
      message: issue.message,
    })),
  });
}

export const createRefundRequestController: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }
    const parsed = createRefundRequestSchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error);

    const refund = await createRefundRequest(req.user.id, parsed.data);
    return sendResponse(res, 201, {
      success: true,
      message: "Refund request submitted successfully.",
      data: refund,
    });
  } catch (error) {
    next(error);
  }
};

export const listMyRefundsController: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }
    const parsed = refundListQuerySchema.safeParse(req.query);
    if (!parsed.success) return validationError(res, parsed.error);

    const result = await listMyRefundRequests(req.user.id, parsed.data);
    return sendResponse(res, 200, {
      success: true,
      message: "Refund requests retrieved successfully.",
      data: {
        refunds: result.items,
        total: result.total,
        currentPage: result.page,
        totalPages: result.totalPages,
        pageSize: result.limit,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const listAdminRefundsController: RequestHandler = async (req, res, next) => {
  try {
    const parsed = adminRefundListQuerySchema.safeParse(req.query);
    if (!parsed.success) return validationError(res, parsed.error);

    const result = await listAdminRefundRequests(parsed.data);
    return sendResponse(res, 200, {
      success: true,
      message: "Refund requests retrieved successfully.",
      data: {
        refunds: result.items,
        total: result.total,
        currentPage: result.page,
        totalPages: result.totalPages,
        pageSize: result.limit,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const approveRefundAdminController: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }
    const refundId = getValidObjectId(req.params.id);
    if (!refundId) {
      return res.status(400).json({ success: false, message: "Invalid refund ID." });
    }

    const refund = await approveRefundAsAdmin({
      refundId,
      actorUserId: req.user.id,
      requestId: getRequestId(req),
    });
    return sendResponse(res, 200, {
      success: true,
      message: "Refund request approved successfully.",
      data: refund,
    });
  } catch (error) {
    next(error);
  }
};

export const rejectRefundAdminController: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }
    const refundId = getValidObjectId(req.params.id);
    if (!refundId) {
      return res.status(400).json({ success: false, message: "Invalid refund ID." });
    }
    const parsed = rejectRefundSchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error);

    const refund = await rejectRefundAsAdmin({
      refundId,
      actorUserId: req.user.id,
      reason: parsed.data.reason,
      requestId: getRequestId(req),
    });
    return sendResponse(res, 200, {
      success: true,
      message: "Refund request rejected successfully.",
      data: refund,
    });
  } catch (error) {
    next(error);
  }
};

export const processRefundAdminController: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }
    const refundId = getValidObjectId(req.params.id);
    if (!refundId) {
      return res.status(400).json({ success: false, message: "Invalid refund ID." });
    }

    const refund = await processRefundAsAdmin({
      refundId,
      actorUserId: req.user.id,
      requestId: getRequestId(req),
    });
    return sendResponse(res, 200, {
      success: true,
      message: "Refund processed successfully.",
      data: refund,
    });
  } catch (error) {
    next(error);
  }
};
