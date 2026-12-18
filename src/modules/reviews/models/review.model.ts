import mongoose, {
  Schema,
  type InferSchemaType,
  type Model,
} from "mongoose";
import {
  REVIEW_COMMENT_MAX_LENGTH,
  REVIEW_RATING_MAX,
  REVIEW_RATING_MIN,
} from "../types/review.constants.js";
import {
  DEFAULT_REVIEW_VISIBILITY_STATUS,
  REVIEW_VISIBILITY_STATUSES,
} from "../types/review-status.js";

const reviewSchema = new Schema(
  {
    productId: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },

    buyerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // Verified-purchase linkage: service must ensure this order belongs to buyer
    // and contains the product with successful payment.
    orderId: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      required: true,
    },

    rating: {
      type: Number,
      required: true,
      min: REVIEW_RATING_MIN,
      max: REVIEW_RATING_MAX,
      validate: {
        validator: (value: number) =>
          Number.isInteger(value) &&
          value >= REVIEW_RATING_MIN &&
          value <= REVIEW_RATING_MAX,
        message: `Rating must be an integer between ${REVIEW_RATING_MIN} and ${REVIEW_RATING_MAX}.`,
      },
    },

    comment: {
      type: String,
      required: false,
      trim: true,
      maxlength: REVIEW_COMMENT_MAX_LENGTH,
      default: null,
    },

    visibilityStatus: {
      type: String,
      enum: [...REVIEW_VISIBILITY_STATUSES],
      required: true,
      default: DEFAULT_REVIEW_VISIBILITY_STATUS,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// One review per buyer per product.
reviewSchema.index(
  { productId: 1, buyerId: 1 },
  { unique: true, name: "reviews_product_buyer_unique" }
);

reviewSchema.index({ productId: 1, createdAt: -1 }, { name: "reviews_product_createdAt" });
reviewSchema.index({ productId: 1, visibilityStatus: 1, createdAt: -1 }, { name: "reviews_product_visibility_createdAt" });
reviewSchema.index({ buyerId: 1, createdAt: -1 }, { name: "reviews_buyer_createdAt" });
reviewSchema.index({ orderId: 1 }, { name: "reviews_orderId" });

export type ReviewDocument = InferSchemaType<typeof reviewSchema>;

export const Review: Model<ReviewDocument> =
  (mongoose.models.Review as Model<ReviewDocument>) ||
  mongoose.model<ReviewDocument>("Review", reviewSchema);
