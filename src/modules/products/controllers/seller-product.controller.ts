import type { RequestHandler } from "express";
import mongoose from "mongoose";
import { sendResponse } from "../../../utils/api-response.js";
import {
  archiveSellerProduct,
  createSellerProduct,
  deleteSellerProduct,
  getSellerProduct,
  listSellerProducts,
  updateSellerProduct,
} from "../services/product.service.js";
import type {
  CreateProductInput,
  UpdateProductInput,
} from "../validations/product.validation.js";

function getValidProductId(value: unknown): string | null {
  if (typeof value !== "string" || !mongoose.isValidObjectId(value)) {
    return null;
  }

  return value;
}

export const createSellerProductController: RequestHandler = async (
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

    const product = await createSellerProduct(
      req.user.id,
      req.body as CreateProductInput
    );

    return sendResponse(res, 201, {
      success: true,
      message: "Product created successfully and submitted for review.",
      data: product,
    });
  } catch (error) {
    next(error);
  }
};

export const listSellerProductsController: RequestHandler = async (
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

    const products = await listSellerProducts(req.user.id);

    return sendResponse(res, 200, {
      success: true,
      message: "Seller products retrieved successfully.",
      data: products,
    });
  } catch (error) {
    next(error);
  }
};

export const getSellerProductController: RequestHandler = async (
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

    const productId = getValidProductId(req.params.id);
    if (!productId) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    const product = await getSellerProduct(req.user.id, productId);

    return sendResponse(res, 200, {
      success: true,
      message: "Seller product retrieved successfully.",
      data: product,
    });
  } catch (error) {
    next(error);
  }
};

export const updateSellerProductController: RequestHandler = async (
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

    const productId = getValidProductId(req.params.id);
    if (!productId) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    const product = await updateSellerProduct(
      req.user.id,
      productId,
      req.body as UpdateProductInput
    );

    return sendResponse(res, 200, {
      success: true,
      message: "Product updated successfully and submitted for review.",
      data: product,
    });
  } catch (error) {
    next(error);
  }
};

export const archiveSellerProductController: RequestHandler = async (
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

    const productId = getValidProductId(req.params.id);
    if (!productId) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    const product = await archiveSellerProduct(req.user.id, productId);

    return sendResponse(res, 200, {
      success: true,
      message: "Product archived successfully.",
      data: product,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteSellerProductController: RequestHandler = async (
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

    const productId = getValidProductId(req.params.id);
    if (!productId) {
      return res.status(400).json({
        success: false,
        message: "Invalid product ID.",
      });
    }

    const result = await deleteSellerProduct(req.user.id, productId);

    return sendResponse(res, 200, {
      success: true,
      message: "Product deleted successfully.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
