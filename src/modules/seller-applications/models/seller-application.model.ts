import mongoose, {
  Schema,
  type InferSchemaType,
  type Model,
} from "mongoose";
import { SELLER_APPLICATION_STATUSES } from "../types/seller-application-status.js";

const sellerApplicationSchema = new Schema(
  {
    applicantId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    storeName: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 100,
    },

    storeDescription: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 1000,
    },

    status: {
      type: String,
      enum: [...SELLER_APPLICATION_STATUSES],
      default: "PENDING",
      required: true,
    },

    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: false,
    },

    reviewedAt: {
      type: Date,
      required: false,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Only one PENDING application is allowed per applicant. Enforced in MongoDB
// so concurrent submissions cannot create duplicate pending applications.
sellerApplicationSchema.index(
  { applicantId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "PENDING" },
    name: "unique_pending_seller_application_per_applicant",
  }
);

export type SellerApplicationDocument = InferSchemaType<
  typeof sellerApplicationSchema
>;

export const SellerApplication: Model<SellerApplicationDocument> =
  (mongoose.models.SellerApplication as Model<SellerApplicationDocument>) ||
  mongoose.model<SellerApplicationDocument>(
    "SellerApplication",
    sellerApplicationSchema
  );
