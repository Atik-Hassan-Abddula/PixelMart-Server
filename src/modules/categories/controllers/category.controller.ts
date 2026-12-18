import type { RequestHandler } from "express";
import mongoose from "mongoose";
import { sendResponse } from "../../../utils/api-response.js";
import {
  createCategory,
  deactivateCategory,
  listCategories,
  updateCategory,
} from "../services/category.service.js";
import type {
  CreateCategoryInput,
  UpdateCategoryInput,
} from "../validations/category.validation.js";

function getValidCategoryId(value: unknown): string | null {
  if (typeof value !== "string" || !mongoose.isValidObjectId(value)) {
    return null;
  }

  return value;
}

export const createCategoryController: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const category = await createCategory(req.body as CreateCategoryInput);

    return sendResponse(res, 201, {
      success: true,
      message: "Category created successfully.",
      data: category,
    });
  } catch (error) {
    next(error);
  }
};

export const listCategoriesController: RequestHandler = async (
  _req,
  res,
  next
) => {
  try {
    const categories = await listCategories();

    return sendResponse(res, 200, {
      success: true,
      message: "Categories retrieved successfully.",
      data: categories,
    });
  } catch (error) {
    next(error);
  }
};

export const updateCategoryController: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const categoryId = getValidCategoryId(req.params.id);

    if (!categoryId) {
      return res.status(400).json({
        success: false,
        message: "Invalid category ID.",
      });
    }

    const category = await updateCategory(
      categoryId,
      req.body as UpdateCategoryInput
    );

    return sendResponse(res, 200, {
      success: true,
      message: "Category updated successfully.",
      data: category,
    });
  } catch (error) {
    next(error);
  }
};

export const deactivateCategoryController: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const categoryId = getValidCategoryId(req.params.id);

    if (!categoryId) {
      return res.status(400).json({
        success: false,
        message: "Invalid category ID.",
      });
    }

    const category = await deactivateCategory(categoryId);

    return sendResponse(res, 200, {
      success: true,
      message: "Category deactivated successfully.",
      data: category,
    });
  } catch (error) {
    next(error);
  }
};
