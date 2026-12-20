import type { RequestHandler } from "express";
import { sendResponse } from "../../../utils/api-response.js";
import {
  adminDeleteReview,
  createReview,
  deleteMyReview,
  listAdminReviews,
  listMyReviews,
  listProductReviews,
  listSellerReviews,
  setReviewVisibility,
  updateMyReview,
} from "../services/review.service.js";
import {
  adminReviewDeleteSchema,
  adminReviewListQuerySchema,
  createReviewSchema,
  productReviewParamSchema,
  reviewIdParamSchema,
  reviewListQuerySchema,
  reviewVisibilitySchema,
  sellerReviewListQuerySchema,
  updateReviewSchema,
} from "../validations/review.validation.js";

function getUserId(req: any): string {
  return String(req.user?.id ?? "");
}

export const createReviewController: RequestHandler = async (req, res, next) => {
  try {
    const params = productReviewParamSchema.parse(req.params);
    const body = createReviewSchema.parse(req.body);
    const review = await createReview(getUserId(req), params.productId, body);
    return sendResponse(res, 201, {
      success: true,
      message: "Review created successfully.",
      data: review,
    });
  } catch (error) {
    next(error);
  }
};

export const listProductReviewsController: RequestHandler = async (req, res, next) => {
  try {
    const params = productReviewParamSchema.parse(req.params);
    const query = reviewListQuerySchema.parse(req.query);
    const result = await listProductReviews(params.productId, query);
    return sendResponse(res, 200, {
      success: true,
      message: "Product reviews retrieved successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const listMyReviewsController: RequestHandler = async (req, res, next) => {
  try {
    const query = reviewListQuerySchema.parse(req.query);
    const result = await listMyReviews(getUserId(req), query);
    return sendResponse(res, 200, {
      success: true,
      message: "Your reviews retrieved successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const updateMyReviewController: RequestHandler = async (req, res, next) => {
  try {
    const params = reviewIdParamSchema.parse(req.params);
    const body = updateReviewSchema.parse(req.body);
    const review = await updateMyReview(getUserId(req), params.id, body);
    return sendResponse(res, 200, {
      success: true,
      message: "Review updated successfully.",
      data: review,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteMyReviewController: RequestHandler = async (req, res, next) => {
  try {
    const params = reviewIdParamSchema.parse(req.params);
    const result = await deleteMyReview(getUserId(req), params.id);
    return sendResponse(res, 200, {
      success: true,
      message: "Review deleted successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const listSellerReviewsController: RequestHandler = async (req, res, next) => {
  try {
    const query = sellerReviewListQuerySchema.parse(req.query);
    const result = await listSellerReviews(getUserId(req), {
      page: query.page,
      limit: query.limit,
      ...(query.productId ? { productId: query.productId } : {}),
      ...(query.rating !== undefined ? { rating: query.rating } : {}),
    });
    return sendResponse(res, 200, {
      success: true,
      message: "Seller product reviews retrieved successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const listAdminReviewsController: RequestHandler = async (req, res, next) => {
  try {
    const query = adminReviewListQuerySchema.parse(req.query);
    const result = await listAdminReviews({
      page: query.page,
      limit: query.limit,
      ...(query.productId ? { productId: query.productId } : {}),
      ...(query.visibilityStatus ? { visibilityStatus: query.visibilityStatus } : {}),
    });
    return sendResponse(res, 200, {
      success: true,
      message: "Reviews retrieved successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const setReviewVisibilityController: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) return res.status(401).json({ success: false, message: "Authentication required." });
    const params = reviewIdParamSchema.parse(req.params);
    const body = reviewVisibilitySchema.parse(req.body);
    const review = await setReviewVisibility(params.id, body.visibilityStatus, {
      actorUserId: req.user.id,
      requestId: typeof req.headers["x-request-id"] === "string" ? req.headers["x-request-id"] : null,
      moderationReason: body.moderationReason ?? null,
    });
    return sendResponse(res, 200, {
      success: true,
      message: "Review visibility updated successfully.",
      data: review,
    });
  } catch (error) {
    next(error);
  }
};

export const adminDeleteReviewController: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) return res.status(401).json({ success: false, message: "Authentication required." });
    const params = reviewIdParamSchema.parse(req.params);
    const body = adminReviewDeleteSchema.parse(req.body);
    const result = await adminDeleteReview(params.id, {
      actorUserId: req.user.id,
      requestId: typeof req.headers["x-request-id"] === "string" ? req.headers["x-request-id"] : null,
      reason: body.reason,
    });
    return sendResponse(res, 200, {
      success: true,
      message: "Review removed successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
