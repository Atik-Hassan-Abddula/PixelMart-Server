import mongoose, {
  Schema,
  type InferSchemaType,
  type Model,
} from "mongoose";
import {
  DEFAULT_PAYMENT_CURRENCY,
  DEFAULT_PAYMENT_PROVIDER,
  PAYMENT_CURRENCY_CODE_PATTERN,
  PAYMENT_PROVIDERS,
  STRIPE_CHECKOUT_SESSION_ID_MAX_LENGTH,
  STRIPE_EVENT_ID_MAX_LENGTH,
  STRIPE_EVENT_TYPE_MAX_LENGTH,
  STRIPE_PAYMENT_INTENT_ID_MAX_LENGTH,
} from "../types/payment.constants.js";
import {
  DEFAULT_PAYMENT_STATUS,
  PAYMENT_STATUSES,
} from "../types/payment-status.js";

const paymentSchema = new Schema(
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

    provider: {
      type: String,
      enum: [...PAYMENT_PROVIDERS],
      required: true,
      default: DEFAULT_PAYMENT_PROVIDER,
    },

    // Stripe identifiers (safe references only; never secret keys).
    stripeCheckoutSessionId: {
      type: String,
      required: false,
      trim: true,
      maxlength: STRIPE_CHECKOUT_SESSION_ID_MAX_LENGTH,
      default: null,
    },

    stripePaymentIntentId: {
      type: String,
      required: false,
      trim: true,
      maxlength: STRIPE_PAYMENT_INTENT_ID_MAX_LENGTH,
      default: null,
    },

    amount: {
      type: Number,
      required: true,
      validate: {
        validator: (value: number) => Number.isFinite(value) && value > 0,
        message: "Payment amount must be a positive number.",
      },
    },

    currency: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: PAYMENT_CURRENCY_CODE_PATTERN,
      default: DEFAULT_PAYMENT_CURRENCY,
    },

    status: {
      type: String,
      enum: [...PAYMENT_STATUSES],
      required: true,
      default: DEFAULT_PAYMENT_STATUS,
    },

    verifiedAt: {
      type: Date,
      required: false,
      default: null,
    },

    paidAt: {
      type: Date,
      required: false,
      default: null,
    },

    // Provider event tracking for webhook/idempotency auditing (safe fields only).
    lastProviderEventId: {
      type: String,
      required: false,
      trim: true,
      maxlength: STRIPE_EVENT_ID_MAX_LENGTH,
      default: null,
    },

    lastProviderEventType: {
      type: String,
      required: false,
      trim: true,
      maxlength: STRIPE_EVENT_TYPE_MAX_LENGTH,
      default: null,
    },

    lastProviderEventCreatedAt: {
      type: Date,
      required: false,
      default: null,
    },

    failureReason: {
      type: String,
      required: false,
      trim: true,
      maxlength: 500,
      default: null,
    },

    // Safe, non-sensitive metadata only (no secrets, card numbers, tokens).
    metadata: {
      type: Schema.Types.Mixed,
      required: false,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

paymentSchema.pre("validate", function () {
  if (this.status === "SUCCEEDED") {
    if (!this.verifiedAt) {
      this.invalidate("verifiedAt", "verifiedAt is required when payment status is SUCCEEDED.");
    }
    if (!this.paidAt) {
      this.invalidate("paidAt", "paidAt is required when payment status is SUCCEEDED.");
    }
  }

  if (this.status !== "SUCCEEDED" && this.paidAt) {
    this.invalidate("paidAt", "paidAt is only allowed when payment status is SUCCEEDED.");
  }
});

paymentSchema.index({ orderId: 1, createdAt: -1 }, { name: "payments_order_createdAt" });
paymentSchema.index({ buyerId: 1, createdAt: -1 }, { name: "payments_buyer_createdAt" });
paymentSchema.index({ status: 1, createdAt: -1 }, { name: "payments_status_createdAt" });
paymentSchema.index(
  { provider: 1, stripeCheckoutSessionId: 1 },
  {
    unique: true,
    partialFilterExpression: { stripeCheckoutSessionId: { $type: "string" } },
    name: "payments_provider_checkoutSession_unique",
  }
);
paymentSchema.index(
  { provider: 1, stripePaymentIntentId: 1 },
  {
    unique: true,
    partialFilterExpression: { stripePaymentIntentId: { $type: "string" } },
    name: "payments_provider_paymentIntent_unique",
  }
);
paymentSchema.index(
  { provider: 1, lastProviderEventId: 1 },
  {
    unique: true,
    partialFilterExpression: { lastProviderEventId: { $type: "string" } },
    name: "payments_provider_eventId_unique",
  }
);

export type PaymentDocument = InferSchemaType<typeof paymentSchema>;

export const Payment: Model<PaymentDocument> =
  (mongoose.models.Payment as Model<PaymentDocument>) ||
  mongoose.model<PaymentDocument>("Payment", paymentSchema);
