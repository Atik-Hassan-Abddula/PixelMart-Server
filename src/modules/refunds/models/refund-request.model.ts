import mongoose, {
  Schema,
  type InferSchemaType,
  type Model,
} from "mongoose";
import { REFUND_STATUSES } from "../types/refund.types.js";

const refundRequestSchema = new Schema(
  {
    orderId: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      index: true,
    },

    buyerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    paymentId: {
      type: Schema.Types.ObjectId,
      ref: "Payment",
      required: true,
    },

    // Always derived server-side from the paid order/payment (full-order refund workflow).
    amount: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: (value: number) => Number.isFinite(value) && value > 0,
        message: "Refund amount must be a positive number.",
      },
    },

    currency: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      minlength: 3,
      maxlength: 3,
      default: "USD",
    },

    reason: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 500,
    },

    status: {
      type: String,
      enum: [...REFUND_STATUSES],
      required: true,
      default: "PENDING",
    },

    // True only while a request is open (PENDING). Used by the partial unique index so
    // an order can never have two concurrent open refund requests.
    isOpen: {
      type: Boolean,
      required: true,
      default: true,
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

    processedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: false,
      default: null,
    },

    processedAt: {
      type: Date,
      required: false,
      default: null,
    },
  },
  { timestamps: true, versionKey: false }
);

refundRequestSchema.index(
  { orderId: 1 },
  {
    unique: true,
    partialFilterExpression: { isOpen: true },
    name: "refund_requests_open_order_unique",
  }
);
refundRequestSchema.index(
  { buyerId: 1, createdAt: -1, _id: -1 },
  { name: "refund_requests_buyer_createdAt" }
);
refundRequestSchema.index(
  { status: 1, createdAt: -1, _id: -1 },
  { name: "refund_requests_status_createdAt" }
);

export type RefundRequestSchemaDocument = InferSchemaType<typeof refundRequestSchema>;

export const RefundRequest: Model<RefundRequestSchemaDocument> =
  (mongoose.models.RefundRequest as Model<RefundRequestSchemaDocument>) ||
  mongoose.model<RefundRequestSchemaDocument>("RefundRequest", refundRequestSchema);
