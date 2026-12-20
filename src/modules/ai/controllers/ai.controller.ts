import type { RequestHandler } from "express";
import { sendResponse } from "../../../utils/api-response.js";
import { recommendationRequestSchema } from "../validations/ai.validation.js";
import { recommendProducts } from "../services/ai-recommendation.service.js";

export const recommendProductsController: RequestHandler = async (req, res, next) => {
  try {
    const parsed = recommendationRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid recommendation request.",
        errors: parsed.error.issues.map((issue) => ({ field: issue.path.join(".") || "body", message: issue.message })),
      });
    }

    const data = await recommendProducts({
      query: parsed.data.query,
      ...(parsed.data.limit !== undefined ? { limit: parsed.data.limit } : {}),
    });
    return sendResponse(res, 200, {
      success: true,
      message: "Recommendations generated successfully.",
      data,
    });
  } catch (error) {
    next(error);
  }
};
