import type { RequestHandler } from "express";
import { sendResponse } from "../../../utils/api-response.js";
import { listActiveCategories } from "../services/category.service.js";

export const listActiveCategoriesForSellerController: RequestHandler = async (_req, res, next) => {
  try {
    const categories = await listActiveCategories();
    return sendResponse(res, 200, {
      success: true,
      message: "Active categories retrieved successfully.",
      data: categories,
    });
  } catch (error) {
    next(error);
  }
};
