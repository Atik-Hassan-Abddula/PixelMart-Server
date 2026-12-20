import type { RequestHandler } from "express";
import mongoose from "mongoose";
import { sendResponse } from "../../../utils/api-response.js";
import {
  approveSellerApplication,
  getMySellerApplication,
  listSellerApplications,
  rejectSellerApplication,
  submitSellerApplication,
} from "../services/seller-application.service.js";
import type { CreateSellerApplicationInput } from "../validations/seller-application.validation.js";

function getValidApplicationId(value: unknown): string | null {
  if (typeof value !== "string" || !mongoose.isValidObjectId(value)) {
    return null;
  }

  return value;
}

export const submitSellerApplicationController: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const application = await submitSellerApplication(
      req.user.id,
      req.body as CreateSellerApplicationInput
    );

    return sendResponse(res, 201, {
      success: true,
      message: "Seller application submitted successfully.",
      data: application,
    });
  } catch (error) {
    next(error);
  }
};

export const getMySellerApplicationController: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const application = await getMySellerApplication(req.user.id);

    return sendResponse(res, 200, {
      success: true,
      message: "Seller application retrieved successfully.",
      data: application,
    });
  } catch (error) {
    next(error);
  }
};

export const listSellerApplicationsController: RequestHandler = async (
  _req,
  res,
  next
) => {
  try {
    const applications = await listSellerApplications();

    return sendResponse(res, 200, {
      success: true,
      message: "Seller applications retrieved successfully.",
      data: applications,
    });
  } catch (error) {
    next(error);
  }
};

export const approveSellerApplicationController: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const applicationId = getValidApplicationId(req.params.id);

    if (!applicationId) {
      return res.status(400).json({
        success: false,
        message: "Invalid application ID.",
      });
    }

    const application = await approveSellerApplication(
      applicationId,
      req.user.id,
      { requestId: typeof req.headers["x-request-id"] === "string" ? req.headers["x-request-id"] : null }
    );

    return sendResponse(res, 200, {
      success: true,
      message: "Seller application approved successfully.",
      data: application,
    });
  } catch (error) {
    next(error);
  }
};

export const rejectSellerApplicationController: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const applicationId = getValidApplicationId(req.params.id);

    if (!applicationId) {
      return res.status(400).json({
        success: false,
        message: "Invalid application ID.",
      });
    }

    const application = await rejectSellerApplication(
      applicationId,
      req.user.id,
      { requestId: typeof req.headers["x-request-id"] === "string" ? req.headers["x-request-id"] : null }
    );

    return sendResponse(res, 200, {
      success: true,
      message: "Seller application rejected successfully.",
      data: application,
    });
  } catch (error) {
    next(error);
  }
};
