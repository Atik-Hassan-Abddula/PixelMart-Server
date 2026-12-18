import { z } from "zod";
import { PRODUCT_STATUSES } from "../types/product-status.js";
import { PRODUCT_REJECTION_REASON_MAX_LENGTH } from "../types/product.constants.js";

const optionalPositiveInt = z
  .string()
  .regex(/^\d+$/, "Must be a positive integer.")
  .optional();

export const adminProductListQuerySchema = z
  .object({
    page: optionalPositiveInt,
    limit: optionalPositiveInt,
    status: z.enum(PRODUCT_STATUSES).optional(),
    search: z.string().trim().min(1).max(150).optional(),
  })
  .strict();

export interface AdminProductListQuery {
  page: number;
  limit: number;
  status?: (typeof PRODUCT_STATUSES)[number];
  search?: string;
}

export function parseAdminProductListQuery(input: unknown):
  | { success: true; data: AdminProductListQuery }
  | { success: false; errors: Array<{ field: string; message: string }> } {
  const parsed = adminProductListQuerySchema.safeParse(input);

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
  const limit = parsed.data.limit ? Number.parseInt(parsed.data.limit, 10) : 10;

  const errors: Array<{ field: string; message: string }> = [];
  if (page < 1) errors.push({ field: "page", message: "Page must be at least 1." });
  if (limit < 1 || limit > 50) {
    errors.push({ field: "limit", message: "Limit must be between 1 and 50." });
  }

  if (errors.length > 0) {
    return { success: false, errors };
  }

  return {
    success: true,
    data: {
      page,
      limit,
      ...(parsed.data.status ? { status: parsed.data.status } : {}),
      ...(parsed.data.search ? { search: parsed.data.search } : {}),
    },
  };
}

export const rejectProductSchema = z
  .object({
    rejectionReason: z
      .string()
      .trim()
      .min(1, "Rejection reason is required.")
      .max(
        PRODUCT_REJECTION_REASON_MAX_LENGTH,
        `Rejection reason cannot exceed ${PRODUCT_REJECTION_REASON_MAX_LENGTH} characters.`
      ),
  })
  .strict();

export type RejectProductInput = z.infer<typeof rejectProductSchema>;
