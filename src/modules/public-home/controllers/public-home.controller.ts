import type { RequestHandler } from "express";
import { z } from "zod";
import { sendResponse } from "../../../utils/api-response.js";
import { listFeaturedCreators, listHomepageReviews, listPublicActiveCategories } from "../services/public-home.service.js";

const creatorsQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(50).default(8),
}).strict();

const reviewsQuerySchema = z.object({
  page: z.coerce.number().int().positive().max(10000).default(1),
  limit: z.coerce.number().int().positive().max(50).default(10),
}).strict();

export const listPublicCategoriesController: RequestHandler = async (_req, res, next) => {
  try {
    const categories = await listPublicActiveCategories();
    return sendResponse(res, 200, {
      success: true,
      message: "Active categories retrieved successfully.",
      data: categories,
    });
  } catch (error) {
    next(error);
  }
};

export const listFeaturedCreatorsController: RequestHandler = async (req, res, next) => {
  try {
    const query = creatorsQuerySchema.parse(req.query);
    const creators = await listFeaturedCreators(query.limit);
    return sendResponse(res, 200, {
      success: true,
      message: "Featured creators retrieved successfully.",
      data: creators,
    });
  } catch (error) {
    next(error);
  }
};

export const listHomepageReviewsController: RequestHandler = async (req, res, next) => {
  try {
    const query = reviewsQuerySchema.parse(req.query);
    const result = await listHomepageReviews(query);
    return sendResponse(res, 200, {
      success: true,
      message: "Homepage reviews retrieved successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
