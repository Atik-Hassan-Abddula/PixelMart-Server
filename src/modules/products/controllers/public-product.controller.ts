import type { RequestHandler } from "express";
import { sendResponse } from "../../../utils/api-response.js";
import {
  getPublicProductById,
  listPublicProducts,
} from "../services/public-product.service.js";
import { parsePublicProductListQuery } from "../validations/public-product.validation.js";

export const listPublicProductsController: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const parsed = parsePublicProductListQuery(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid query parameters.",
        errors: parsed.errors,
      });
    }

    const result = await listPublicProducts(parsed.data);

    return sendResponse(res, 200, {
      success: true,
      message: "Products retrieved successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const getPublicProductByIdController: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const product = await getPublicProductById(String(req.params.id ?? ""));

    return sendResponse(res, 200, {
      success: true,
      message: "Product retrieved successfully.",
      data: product,
    });
  } catch (error) {
    next(error);
  }
};
