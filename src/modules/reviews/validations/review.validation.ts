import { z } from "zod";
import {
  REVIEW_COMMENT_MAX_LENGTH,
  REVIEW_RATING_MAX,
  REVIEW_RATING_MIN,
} from "../types/review.constants.js";

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-f0-9]{24}$/i, "Invalid ID.");

// Client-facing review creation input.
// buyerId, sellerId, payment status, visibility/moderation status, and
// verified-purchase flags are server-controlled.
export const createReviewSchema = z
  .object({
    orderId: objectIdSchema,
    rating: z
      .number()
      .int(`Rating must be an integer between ${REVIEW_RATING_MIN} and ${REVIEW_RATING_MAX}.`)
      .min(REVIEW_RATING_MIN, `Rating must be at least ${REVIEW_RATING_MIN}.`)
      .max(REVIEW_RATING_MAX, `Rating cannot exceed ${REVIEW_RATING_MAX}.`),
    comment: z
      .string()
      .trim()
      .max(
        REVIEW_COMMENT_MAX_LENGTH,
        `Comment cannot exceed ${REVIEW_COMMENT_MAX_LENGTH} characters.`
      )
      .optional(),
  })
  .strict();

export type CreateReviewInput = z.infer<typeof createReviewSchema>;

export const updateReviewSchema = z
  .object({
    rating: z
      .number()
      .int(`Rating must be an integer between ${REVIEW_RATING_MIN} and ${REVIEW_RATING_MAX}.`)
      .min(REVIEW_RATING_MIN, `Rating must be at least ${REVIEW_RATING_MIN}.`)
      .max(REVIEW_RATING_MAX, `Rating cannot exceed ${REVIEW_RATING_MAX}.`)
      .optional(),
    comment: z
      .string()
      .trim()
      .max(
        REVIEW_COMMENT_MAX_LENGTH,
        `Comment cannot exceed ${REVIEW_COMMENT_MAX_LENGTH} characters.`
      )
      .optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.rating === undefined && data.comment === undefined) {
      ctx.addIssue({
        code: "custom",
        path: [],
        message: "At least one review field must be provided.",
      });
    }
  });

export type UpdateReviewInput = z.infer<typeof updateReviewSchema>;

export const reviewIdParamSchema = z
  .object({
    id: objectIdSchema,
  })
  .strict();

export type ReviewIdParams = z.infer<typeof reviewIdParamSchema>;

export const productReviewParamSchema = z
  .object({
    productId: objectIdSchema,
  })
  .strict();

const positiveInt = z.coerce.number().int().positive();

export const reviewListQuerySchema = z
  .object({
    page: positiveInt.max(10000).default(1),
    limit: positiveInt.max(100).default(10),
  })
  .strict();

export type ReviewListQuery = z.infer<typeof reviewListQuerySchema>;

export const adminReviewListQuerySchema = z
  .object({
    page: positiveInt.max(10000).default(1),
    limit: positiveInt.max(100).default(10),
    productId: objectIdSchema.optional(),
    visibilityStatus: z.enum(["VISIBLE", "HIDDEN"]).optional(),
  })
  .strict();

export type AdminReviewListQuery = z.infer<typeof adminReviewListQuerySchema>;

export const sellerReviewListQuerySchema = z
  .object({
    page: positiveInt.max(10000).default(1),
    limit: positiveInt.max(100).default(10),
    productId: objectIdSchema.optional(),
    rating: z.coerce.number().int().min(1).max(5).optional(),
  })
  .strict();

export type SellerReviewListQuery = z.infer<typeof sellerReviewListQuerySchema>;

export const reviewVisibilitySchema = z
  .object({
    visibilityStatus: z.enum(["VISIBLE", "HIDDEN"]),
    moderationReason: z.string().trim().max(500).optional(),
  })
  .strict();

export type ReviewVisibilityInput = z.infer<typeof reviewVisibilitySchema>;

export const adminReviewDeleteSchema = z
  .object({
    reason: z.string().trim().min(1, "Moderation reason is required.").max(500, "Reason cannot exceed 500 characters."),
  })
  .strict();

export type AdminReviewDeleteInput = z.infer<typeof adminReviewDeleteSchema>;
