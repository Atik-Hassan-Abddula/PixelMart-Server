import { z } from "zod";
import { OBJECT_ID_PATTERN } from "../types/product.constants.js";

const optionalPositiveInt = z
  .string()
  .regex(/^\d+$/, "Must be a positive integer.")
  .optional();

const optionalNumber = z
  .string()
  .regex(/^\d+(\.\d+)?$/, "Must be a valid number.")
  .optional();

export const publicProductListQuerySchema = z
  .object({
    page: optionalPositiveInt,
    limit: optionalPositiveInt,
    search: z.string().trim().min(1).max(150).optional(),
    category: z.string().trim().regex(OBJECT_ID_PATTERN, "Invalid category ID.").optional(),
    minPrice: optionalNumber,
    maxPrice: optionalNumber,
    minRating: optionalNumber,
    fileType: z.string().trim().min(1).max(127).toLowerCase().optional(),
    sort: z.enum(["price_asc", "price_desc", "newest", "best_selling"]).optional(),
  })
  .strict();

export type PublicProductSort = "price_asc" | "price_desc" | "newest" | "best_selling";

export interface PublicProductListQuery {
  page: number;
  limit: number;
  search?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  fileType?: string;
  sort: PublicProductSort;
}

export function parsePublicProductListQuery(input: unknown):
  | { success: true; data: PublicProductListQuery }
  | { success: false; errors: Array<{ field: string; message: string }> } {
  const parsed = publicProductListQuerySchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      errors: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "query",
        message: issue.message,
      })),
    };
  }

  const page = parsed.data.page ? Number.parseInt(parsed.data.page, 10) : 1;
  const limit = parsed.data.limit ? Number.parseInt(parsed.data.limit, 10) : 12;
  const minPrice = parsed.data.minPrice !== undefined ? Number(parsed.data.minPrice) : undefined;
  const maxPrice = parsed.data.maxPrice !== undefined ? Number(parsed.data.maxPrice) : undefined;
  const minRating = parsed.data.minRating !== undefined ? Number(parsed.data.minRating) : undefined;

  const errors: Array<{ field: string; message: string }> = [];
  if (page < 1) errors.push({ field: "page", message: "Page must be at least 1." });
  if (limit < 1 || limit > 50) errors.push({ field: "limit", message: "Limit must be between 1 and 50." });
  if (minPrice !== undefined && (!Number.isFinite(minPrice) || minPrice < 0)) {
    errors.push({ field: "minPrice", message: "minPrice must be a non-negative number." });
  }
  if (maxPrice !== undefined && (!Number.isFinite(maxPrice) || maxPrice < 0)) {
    errors.push({ field: "maxPrice", message: "maxPrice must be a non-negative number." });
  }
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    errors.push({ field: "minPrice", message: "minPrice cannot be greater than maxPrice." });
  }
  if (minRating !== undefined && (!Number.isFinite(minRating) || minRating < 0 || minRating > 5)) {
    errors.push({ field: "minRating", message: "minRating must be between 0 and 5." });
  }

  if (errors.length > 0) return { success: false, errors };

  return {
    success: true,
    data: {
      page,
      limit,
      sort: parsed.data.sort ?? "newest",
      ...(parsed.data.search ? { search: parsed.data.search } : {}),
      ...(parsed.data.category ? { category: parsed.data.category } : {}),
      ...(minPrice !== undefined ? { minPrice } : {}),
      ...(maxPrice !== undefined ? { maxPrice } : {}),
      ...(minRating !== undefined ? { minRating } : {}),
      ...(parsed.data.fileType ? { fileType: parsed.data.fileType } : {}),
    },
  };
}
