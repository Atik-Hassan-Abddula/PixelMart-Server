import mongoose from "mongoose";
import { Payment } from "../models/payment.model.js";
import type { PaymentProvider } from "../types/payment.constants.js";
import type { PaymentStatus } from "../types/payment-status.js";

export interface PaymentCreateData {
  orderId: string;
  buyerId: string;
  provider: PaymentProvider;
  stripeCheckoutSessionId?: string | null;
  stripePaymentIntentId?: string | null;
  amount: number;
  currency: string;
  status: PaymentStatus;
  metadata?: Record<string, string | number | boolean | null> | null;
}

function isValidObjectId(id: string): boolean {
  return mongoose.isValidObjectId(id);
}

export const paymentRepository = {
  async create(data: PaymentCreateData) {
    return Payment.create({
      orderId: data.orderId,
      buyerId: data.buyerId,
      provider: data.provider,
      stripeCheckoutSessionId: data.stripeCheckoutSessionId ?? null,
      stripePaymentIntentId: data.stripePaymentIntentId ?? null,
      amount: data.amount,
      currency: data.currency,
      status: data.status,
      metadata: data.metadata ?? null,
      verifiedAt: null,
      paidAt: null,
      lastProviderEventId: null,
      lastProviderEventType: null,
      lastProviderEventCreatedAt: null,
      failureReason: null,
    });
  },

  async findById(paymentId: string) {
    if (!isValidObjectId(paymentId)) return null;
    return Payment.findById(paymentId);
  },

  async findByOrderId(orderId: string) {
    if (!isValidObjectId(orderId)) return null;
    return Payment.find({ orderId }).sort({ createdAt: -1, _id: -1 }).lean();
  },

  async findLatestByOrderId(orderId: string) {
    if (!isValidObjectId(orderId)) return null;
    return Payment.findOne({ orderId }).sort({ createdAt: -1, _id: -1 });
  },

  async findByStripeCheckoutSessionId(
    stripeCheckoutSessionId: string,
    provider: PaymentProvider = "STRIPE"
  ) {
    if (!stripeCheckoutSessionId.trim()) return null;
    return Payment.findOne({ provider, stripeCheckoutSessionId });
  },

  async findByStripeCheckoutSessionIdForBuyer(options: {
    stripeCheckoutSessionId: string;
    buyerId: string;
    provider?: PaymentProvider;
  }) {
    const provider = options.provider ?? "STRIPE";
    if (!options.stripeCheckoutSessionId.trim()) return null;
    if (!isValidObjectId(options.buyerId)) return null;
    return Payment.findOne({
      provider,
      stripeCheckoutSessionId: options.stripeCheckoutSessionId.trim(),
      buyerId: options.buyerId,
    });
  },

  async findByStripePaymentIntentId(
    stripePaymentIntentId: string,
    provider: PaymentProvider = "STRIPE"
  ) {
    if (!stripePaymentIntentId.trim()) return null;
    return Payment.findOne({ provider, stripePaymentIntentId });
  },

  async findByProviderEventId(
    lastProviderEventId: string,
    provider: PaymentProvider = "STRIPE"
  ) {
    if (!lastProviderEventId.trim()) return null;
    return Payment.findOne({ provider, lastProviderEventId });
  },

  async transitionStatus(options: {
    paymentId: string;
    expectedStatus: PaymentStatus;
    nextStatus: PaymentStatus;
    verifiedAt?: Date | null;
    paidAt?: Date | null;
    failureReason?: string | null;
    lastProviderEventId?: string | null;
    lastProviderEventType?: string | null;
    lastProviderEventCreatedAt?: Date | null;
  }) {
    if (!isValidObjectId(options.paymentId)) return null;

    const update: Record<string, unknown> = {
      status: options.nextStatus,
    };

    if (options.verifiedAt !== undefined) update.verifiedAt = options.verifiedAt;
    if (options.paidAt !== undefined) update.paidAt = options.paidAt;
    if (options.failureReason !== undefined) update.failureReason = options.failureReason;
    if (options.lastProviderEventId !== undefined) {
      update.lastProviderEventId = options.lastProviderEventId;
    }
    if (options.lastProviderEventType !== undefined) {
      update.lastProviderEventType = options.lastProviderEventType;
    }
    if (options.lastProviderEventCreatedAt !== undefined) {
      update.lastProviderEventCreatedAt = options.lastProviderEventCreatedAt;
    }

    return Payment.findOneAndUpdate(
      { _id: options.paymentId, status: options.expectedStatus },
      { $set: update },
      { new: true, runValidators: true }
    );
  },

  async updateStripeIdentifiers(options: {
    paymentId: string;
    stripeCheckoutSessionId?: string | null;
    stripePaymentIntentId?: string | null;
  }) {
    if (!isValidObjectId(options.paymentId)) return null;

    const update: Record<string, unknown> = {};
    if (options.stripeCheckoutSessionId !== undefined) {
      update.stripeCheckoutSessionId = options.stripeCheckoutSessionId;
    }
    if (options.stripePaymentIntentId !== undefined) {
      update.stripePaymentIntentId = options.stripePaymentIntentId;
    }

    if (Object.keys(update).length === 0) {
      return Payment.findById(options.paymentId);
    }

    return Payment.findByIdAndUpdate(
      options.paymentId,
      { $set: update },
      { new: true, runValidators: true }
    );
  },

  async markVerifiedSucceeded(options: {
    paymentId: string;
    expectedStatus: PaymentStatus;
    verifiedAt: Date;
    paidAt: Date;
    stripePaymentIntentId?: string | null;
    lastProviderEventId?: string | null;
    lastProviderEventType?: string | null;
    lastProviderEventCreatedAt?: Date | null;
  }) {
    if (!isValidObjectId(options.paymentId)) return null;

    const update: Record<string, unknown> = {
      status: "SUCCEEDED",
      verifiedAt: options.verifiedAt,
      paidAt: options.paidAt,
    };

    if (options.stripePaymentIntentId !== undefined) {
      update.stripePaymentIntentId = options.stripePaymentIntentId;
    }
    if (options.lastProviderEventId !== undefined) {
      update.lastProviderEventId = options.lastProviderEventId;
    }
    if (options.lastProviderEventType !== undefined) {
      update.lastProviderEventType = options.lastProviderEventType;
    }
    if (options.lastProviderEventCreatedAt !== undefined) {
      update.lastProviderEventCreatedAt = options.lastProviderEventCreatedAt;
    }

    return Payment.findOneAndUpdate(
      { _id: options.paymentId, status: options.expectedStatus },
      { $set: update },
      { new: true, runValidators: true }
    );
  },

  async findAdminPaginated(options: { page: number; limit: number; status?: PaymentStatus | undefined; from?: Date | undefined; to?: Date | undefined }) {
    const filter: Record<string, unknown> = {};
    if (options.status) filter.status = options.status;
    if (options.from || options.to) {
      const createdAt: Record<string, Date> = {};
      if (options.from) createdAt.$gte = options.from;
      if (options.to) createdAt.$lte = options.to;
      filter.createdAt = createdAt;
    }
    const skip = (options.page - 1) * options.limit;
    const [payments, total] = await Promise.all([
      Payment.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(options.limit).lean(),
      Payment.countDocuments(filter),
    ]);
    return { payments, total };
  },
};
