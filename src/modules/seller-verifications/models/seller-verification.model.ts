import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import {
  SELLER_VERIFICATION_STATUSES,
  SELLER_VERIFICATION_TYPES,
} from "../types/seller-verification.types.js";

const sellerVerificationSchema = new Schema(
  {
    sellerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    status: {
      type: String,
      enum: [...SELLER_VERIFICATION_STATUSES],
      default: "PENDING",
      required: true,
    },

    verificationType: {
      type: String,
      enum: [...SELLER_VERIFICATION_TYPES],
      required: true,
    },

    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 120,
    },

    businessName: {
      type: String,
      required: false,
      trim: true,
      minlength: 1,
      maxlength: 160,
      default: null,
    },

    country: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },

    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: false,
      default: null,
    },

    reviewedAt: {
      type: Date,
      required: false,
      default: null,
    },

    rejectionReason: {
      type: String,
      required: false,
      trim: true,
      maxlength: 500,
      default: null,
    },

    submittedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Only one PENDING verification request is allowed per seller.
sellerVerificationSchema.index(
  { sellerId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "PENDING" },
    name: "seller_verifications_sellerId_pending_unique",
  }
);

sellerVerificationSchema.index(
  { sellerId: 1, createdAt: -1 },
  { name: "seller_verifications_sellerId_createdAt_desc" }
);

sellerVerificationSchema.index(
  { status: 1, createdAt: -1 },
  { name: "seller_verifications_status_createdAt_desc" }
);

export type SellerVerificationSchemaDocument = InferSchemaType<typeof sellerVerificationSchema>;

export const SellerVerification: Model<SellerVerificationSchemaDocument> =
  (mongoose.models.SellerVerification as Model<SellerVerificationSchemaDocument>) ||
  mongoose.model<SellerVerificationSchemaDocument>("SellerVerification", sellerVerificationSchema);
