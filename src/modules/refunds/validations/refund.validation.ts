import { z } from "zod";
import mongoose from "mongoose";
import { REFUND_STATUSES } from "../types/refund.types.js";

const objectId = z
  .string()
  .trim()
  .refine((value) => mongoose.isValidObjectId(value), "Invalid ID.");

export const createRefundRequestSchema = z
  .object({
    orderId: objectId,
    reason: z
      .string()
      .trim()
      .min(1, "Refund reason is required.")
      .max(500, "Refund reason cannot exceed 500 characters."),
  })
  .strict();

export const refundListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(50).optional().default(20),
  })
  .strict();

export const adminRefundListQuerySchema = z
  .object({
    status: z.enum(REFUND_STATUSES).optional(),
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  })
  .strict();

export const rejectRefundSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(1, "Rejection reason is required.")
      .max(500, "Rejection reason cannot exceed 500 characters."),
  })
  .strict();

export type CreateRefundRequestInput = z.infer<typeof createRefundRequestSchema>;
export type RefundListQuery = z.infer<typeof refundListQuerySchema>;
export type AdminRefundListQuery = z.infer<typeof adminRefundListQuerySchema>;
export type RejectRefundInput = z.infer<typeof rejectRefundSchema>;
