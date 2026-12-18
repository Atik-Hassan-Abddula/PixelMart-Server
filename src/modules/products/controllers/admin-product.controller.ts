import type { RequestHandler } from "express";
import mongoose from "mongoose";
import { sendResponse } from "../../../utils/api-response.js";
import {
  approveAdminProduct,
  archiveAdminProduct,
  getAdminProductById,
  listAdminProducts,
  rejectAdminProduct,
} from "../services/admin-product.service.js";
import {
  parseAdminProductListQuery,
  type RejectProductInput,
} from "../validations/admin-product.validation.js";

function getValidProductId(value: unknown): string | null {
  if (typeof value !== "string" || !mongoose.isValidObjectId(value)) {
    return null;
  }

  return value;
}

export const listAdminProductsController: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const parsed = parseAdminProductListQuery(req.query);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid query parameters.",
        errors: parsed.errors,
      });
    }

    const result = await listAdminProducts(parsed.data);

    return sendResponse(res, 200, {
      success: true,
      message: "Products retrieved successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const getAdminProductByIdController: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const productId = getValidProductId(req.params.id);
    if (!productId) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    const product = await getAdminProductById(productId);

    return sendResponse(res, 200, {
      success: true,
      message: "Product retrieved successfully.",
      data: product,
    });
  } catch (error) {
    next(error);
  }
};

export const approveAdminProductController: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const productId = getValidProductId(req.params.id);
    if (!productId) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    const product = await approveAdminProduct(productId);

    return sendResponse(res, 200, {
      success: true,
      message: "Product approved successfully.",
      data: product,
    });
  } catch (error) {
    next(error);
  }
};

export const rejectAdminProductController: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const productId = getValidProductId(req.params.id);
    if (!productId) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    const product = await rejectAdminProduct(
      productId,
      req.body as RejectProductInput
    );

    return sendResponse(res, 200, {
      success: true,
      message: "Product rejected successfully.",
      data: product,
    });
  } catch (error) {
    next(error);
  }
};

export const archiveAdminProductController: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const productId = getValidProductId(req.params.id);
    if (!productId) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    const product = await archiveAdminProduct(productId);

    return sendResponse(res, 200, {
      success: true,
      message: "Product archived successfully.",
      data: product,
    });
  } catch (error) {
    next(error);
  }
};
