import { z } from "zod";
import { SELLER_VERIFICATION_TYPES } from "../types/seller-verification.types.js";

export const createSellerVerificationSchema = z
  .object({
    verificationType: z.enum(SELLER_VERIFICATION_TYPES),
    fullName: z.string().trim().min(1, "Full name is required.").max(120, "Full name cannot exceed 120 characters."),
    businessName: z
      .string()
      .trim()
      .min(1, "Business name cannot be empty.")
      .max(160, "Business name cannot exceed 160 characters.")
      .optional(),
    country: z.string().trim().min(2, "Country is required.").max(80, "Country cannot exceed 80 characters."),
  })
  .strict();

export type CreateSellerVerificationSchemaInput = z.infer<typeof createSellerVerificationSchema>;

export const sellerVerificationListQuerySchema = z
  .object({
    status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
    sellerId: z.string().trim().regex(/^[a-f0-9]{24}$/i, "Invalid seller ID.").optional(),
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  })
  .strict();

export const rejectSellerVerificationSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(1, "Rejection reason is required.")
      .max(500, "Rejection reason cannot exceed 500 characters."),
  })
  .strict();

export type RejectSellerVerificationSchemaInput = z.infer<typeof rejectSellerVerificationSchema>;
