import type { RequestHandler } from "express";
import { sendResponse } from "../../../utils/api-response.js";
import {
  getMySellerVerification,
  submitSellerVerification,
} from "../services/seller-verification.service.js";
import type { CreateSellerVerificationInput } from "../types/seller-verification.types.js";

export const submitSellerVerificationController: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }

    const verification = await submitSellerVerification(req.user.id, req.body as CreateSellerVerificationInput);

    return sendResponse(res, 201, {
      success: true,
      message: "Seller verification request submitted successfully.",
      data: verification,
    });
  } catch (error) {
    next(error);
  }
};

export const getMySellerVerificationController: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }

    const result = await getMySellerVerification(req.user.id);

    return sendResponse(res, 200, {
      success: true,
      message:
        result.status === "NOT_SUBMITTED"
          ? "No seller verification request found."
          : "Seller verification status retrieved successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
