import mongoose from "mongoose";
import { StripeWebhookEvent } from "../models/stripe-webhook-event.model.js";
import type { StripeWebhookProvider } from "../types/webhook-event.constants.js";

export interface StripeWebhookEventCreateData {
  provider: StripeWebhookProvider;
  stripeEventId: string;
  eventType: string;
  receivedAt: Date;
  stripeCheckoutSessionId?: string | null;
  orderId?: string | null;
  paymentId?: string | null;
}

function isValidObjectId(id: string): boolean {
  return mongoose.isValidObjectId(id);
}

export const stripeWebhookEventRepository = {
  async findByProviderEventId(provider: StripeWebhookProvider, stripeEventId: string) {
    return StripeWebhookEvent.findOne({ provider, stripeEventId });
  },

  async createPending(data: StripeWebhookEventCreateData) {
    return StripeWebhookEvent.create({
      provider: data.provider,
      stripeEventId: data.stripeEventId,
      eventType: data.eventType,
      status: "PENDING",
      receivedAt: data.receivedAt,
      processedAt: null,
      failedAt: null,
      failureMessage: null,
      attempts: 0,
      processingStartedAt: null,
      processingToken: null,
      stripeCheckoutSessionId: data.stripeCheckoutSessionId ?? null,
      orderId: data.orderId && isValidObjectId(data.orderId) ? data.orderId : null,
      paymentId: data.paymentId && isValidObjectId(data.paymentId) ? data.paymentId : null,
    });
  },

  async claimForProcessing(options: {
    provider: StripeWebhookProvider;
    stripeEventId: string;
    processingToken: string;
    leaseMs: number;
    now?: Date;
  }) {
    const now = options.now ?? new Date();
    const staleBefore = new Date(now.getTime() - options.leaseMs);

    // Claim PENDING/FAILED, or stale PROCESSING leases (crash recovery).
    // PROCESSED stays terminal. Recent PROCESSING leases are not reclaimed.
    return StripeWebhookEvent.findOneAndUpdate(
      {
        provider: options.provider,
        stripeEventId: options.stripeEventId,
        $or: [
          { status: { $in: ["PENDING", "FAILED"] } },
          { status: "PROCESSING", processingStartedAt: { $lte: staleBefore } },
          { status: "PROCESSING", processingStartedAt: null },
        ],
      },
      {
        $set: {
          status: "PROCESSING",
          processingStartedAt: now,
          processingToken: options.processingToken,
          failedAt: null,
          failureMessage: null,
        },
        $inc: { attempts: 1 },
      },
      { new: true }
    );
  },

  async markProcessed(options: {
    provider: StripeWebhookProvider;
    stripeEventId: string;
    processingToken: string;
    processedAt: Date;
  }) {
    return StripeWebhookEvent.findOneAndUpdate(
      {
        provider: options.provider,
        stripeEventId: options.stripeEventId,
        status: "PROCESSING",
        processingToken: options.processingToken,
      },
      {
        $set: {
          status: "PROCESSED",
          processedAt: options.processedAt,
          processingStartedAt: null,
          processingToken: null,
          failedAt: null,
          failureMessage: null,
        },
      },
      { new: true }
    );
  },

  async markFailed(options: {
    provider: StripeWebhookProvider;
    stripeEventId: string;
    processingToken: string;
    failureMessage: string;
    failedAt?: Date;
  }) {
    return StripeWebhookEvent.findOneAndUpdate(
      {
        provider: options.provider,
        stripeEventId: options.stripeEventId,
        status: "PROCESSING",
        processingToken: options.processingToken,
      },
      {
        $set: {
          status: "FAILED",
          failedAt: options.failedAt ?? new Date(),
          failureMessage: options.failureMessage.slice(0, 500),
          processingStartedAt: null,
          processingToken: null,
        },
      },
      { new: true }
    );
  },
};
