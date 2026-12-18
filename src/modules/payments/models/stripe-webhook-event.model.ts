import mongoose, {
  Schema,
  type InferSchemaType,
  type Model,
} from "mongoose";
import {
  DEFAULT_STRIPE_WEBHOOK_EVENT_STATUS,
  STRIPE_WEBHOOK_EVENT_STATUSES,
  STRIPE_WEBHOOK_PROVIDERS,
} from "../types/webhook-event.constants.js";

const stripeWebhookEventSchema = new Schema(
  {
    provider: {
      type: String,
      enum: [...STRIPE_WEBHOOK_PROVIDERS],
      required: true,
      default: "STRIPE",
    },

    stripeEventId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },

    eventType: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },

    status: {
      type: String,
      enum: [...STRIPE_WEBHOOK_EVENT_STATUSES],
      required: true,
      default: DEFAULT_STRIPE_WEBHOOK_EVENT_STATUS,
    },

    receivedAt: {
      type: Date,
      required: true,
    },

    processedAt: {
      type: Date,
      required: false,
      default: null,
    },

    failedAt: {
      type: Date,
      required: false,
      default: null,
    },

    failureMessage: {
      type: String,
      required: false,
      trim: true,
      maxlength: 500,
      default: null,
    },

    attempts: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },

    processingStartedAt: {
      type: Date,
      required: false,
      default: null,
    },

    processingToken: {
      type: String,
      required: false,
      trim: true,
      maxlength: 128,
      default: null,
    },

    // Minimal safe linkage fields for auditing/recovery.
    stripeCheckoutSessionId: {
      type: String,
      required: false,
      trim: true,
      maxlength: 255,
      default: null,
    },

    orderId: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      required: false,
      default: null,
    },

    paymentId: {
      type: Schema.Types.ObjectId,
      ref: "Payment",
      required: false,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

stripeWebhookEventSchema.index(
  { provider: 1, stripeEventId: 1 },
  { unique: true, name: "stripe_webhook_events_provider_eventId_unique" }
);
stripeWebhookEventSchema.index(
  { status: 1, createdAt: -1 },
  { name: "stripe_webhook_events_status_createdAt" }
);

export type StripeWebhookEventDocument = InferSchemaType<
  typeof stripeWebhookEventSchema
>;

export const StripeWebhookEvent: Model<StripeWebhookEventDocument> =
  (mongoose.models.StripeWebhookEvent as Model<StripeWebhookEventDocument>) ||
  mongoose.model<StripeWebhookEventDocument>(
    "StripeWebhookEvent",
    stripeWebhookEventSchema
  );
