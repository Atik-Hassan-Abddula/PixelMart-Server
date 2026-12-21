import type { RequestHandler } from "express";
import mongoose from "mongoose";
import { sendResponse } from "../../../utils/api-response.js";
import {
  approveSellerVerificationAdmin,
  getSellerVerificationByIdAdmin,
  listSellerVerificationsAdmin,
  rejectSellerVerificationAdmin,
} from "../services/seller-verification.service.js";
import type { SellerVerificationStatus } from "../types/seller-verification.types.js";

const ALLOWED_STATUSES: SellerVerificationStatus[] = ["PENDING", "APPROVED", "REJECTED"];

function getValidObjectId(value: unknown): string | null {
  if (typeof value !== "string" || !mongoose.isValidObjectId(value)) return null;
  return value;
}

export const listSellerVerificationsAdminController: RequestHandler = async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 20) || 20));
    const statusRaw = typeof req.query.status === "string" ? req.query.status : undefined;
    const status = ALLOWED_STATUSES.includes(statusRaw as SellerVerificationStatus)
      ? (statusRaw as SellerVerificationStatus)
      : undefined;

    const result = await listSellerVerificationsAdmin({
      page,
      limit,
      ...(status ? { status } : {}),
    });

    return sendResponse(res, 200, {
      success: true,
      message: "Seller verification requests retrieved successfully.",
      data: {
        verifications: result.items,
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

export const getSellerVerificationAdminController: RequestHandler = async (req, res, next) => {
  try {
    const verificationId = getValidObjectId(req.params.id);
    if (!verificationId) {
      return res.status(400).json({ success: false, message: "Invalid verification ID." });
    }

    const verification = await getSellerVerificationByIdAdmin(verificationId);
    return sendResponse(res, 200, {
      success: true,
      message: "Seller verification request retrieved successfully.",
      data: verification,
    });
  } catch (error) {
    next(error);
  }
};

export const approveSellerVerificationAdminController: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }
    const verificationId = getValidObjectId(req.params.id);
    if (!verificationId) {
      return res.status(400).json({ success: false, message: "Invalid verification ID." });
    }

    const verification = await approveSellerVerificationAdmin(verificationId, req.user.id, {
      requestId: typeof req.headers["x-request-id"] === "string" ? req.headers["x-request-id"] : null,
    });

    return sendResponse(res, 200, {
      success: true,
      message: "Seller verification request approved successfully.",
      data: verification,
    });
  } catch (error) {
    next(error);
  }
};

export const rejectSellerVerificationAdminController: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }
    const verificationId = getValidObjectId(req.params.id);
    if (!verificationId) {
      return res.status(400).json({ success: false, message: "Invalid verification ID." });
    }

    const reason = typeof (req.body as { reason?: unknown } | undefined)?.reason === "string"
      ? (req.body as { reason: string }).reason
      : "";
    if (!reason.trim()) {
      return res.status(400).json({ success: false, message: "Rejection reason is required." });
    }
    if (reason.trim().length > 500) {
      return res.status(400).json({ success: false, message: "Rejection reason cannot exceed 500 characters." });
    }

    const verification = await rejectSellerVerificationAdmin(verificationId, req.user.id, reason, {
      requestId: typeof req.headers["x-request-id"] === "string" ? req.headers["x-request-id"] : null,
    });

    return sendResponse(res, 200, {
      success: true,
      message: "Seller verification request rejected successfully.",
      data: verification,
    });
  } catch (error) {
    next(error);
  }
};
