import { z } from "zod";
import {
  CATEGORY_NAME_MAX_LENGTH,
  CATEGORY_NAME_MIN_LENGTH,
  CATEGORY_SLUG_MAX_LENGTH,
  CATEGORY_SLUG_PATTERN,
} from "../types/category.constants.js";

const nameSchema = z
  .string()
  .trim()
  .min(
    CATEGORY_NAME_MIN_LENGTH,
    `Category name must be at least ${CATEGORY_NAME_MIN_LENGTH} characters long.`
  )
  .max(
    CATEGORY_NAME_MAX_LENGTH,
    `Category name cannot exceed ${CATEGORY_NAME_MAX_LENGTH} characters.`
  );

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Category slug is required.")
  .max(
    CATEGORY_SLUG_MAX_LENGTH,
    `Category slug cannot exceed ${CATEGORY_SLUG_MAX_LENGTH} characters.`
  )
  .regex(
    CATEGORY_SLUG_PATTERN,
    "Category slug may contain only lowercase letters, numbers, and single hyphens."
  );

export const createCategorySchema = z
  .object({
    name: nameSchema,
    slug: slugSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;

export const updateCategorySchema = z
  .object({
    name: nameSchema.optional(),
    slug: slugSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (Object.keys(data).length === 0) {
      ctx.addIssue({
        code: "custom",
        path: [],
        message: "At least one category field must be provided.",
      });
    }
  });

export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
