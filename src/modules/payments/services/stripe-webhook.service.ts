import crypto from "node:crypto";
import type Stripe from "stripe";
import { getStripeClient, getStripeWebhookSecret, getStripeCheckoutCurrency } from "../../../config/stripe.js";
import { stripeWebhookEventRepository } from "../repositories/stripe-webhook-event.repository.js";
import { paymentRepository } from "../repositories/payment.repository.js";
import { orderRepository } from "../../orders/repositories/order.repository.js";
import { safeNotify } from "../../notifications/services/notification.service.js";
import {
  notifyOrderPaid,
  notifyOrderPaymentFailed,
  notifySystemAlert,
  type OrderItemLike,
} from "../../notifications/services/notification.events.js";

const WEBHOOK_PROCESSING_LEASE_MS = 5 * 60 * 1000; // 5 minutes; stale crash recovery.

async function notifyPaidOrder(order: any): Promise<void> {
  await safeNotify("order paid notifications", () =>
    notifyOrderPaid({
      orderId: order._id.toString(),
      buyerId: order.buyerId.toString(),
      items: (order.items ?? []) as unknown as OrderItemLike[],
    })
  );
}

async function notifyFailedOrder(
  order: any,
  status: "FAILED" | "CANCELLED"
): Promise<void> {
  await safeNotify("order payment failure notifications", () =>
    notifyOrderPaymentFailed({
      orderId: order._id.toString(),
      buyerId: order.buyerId.toString(),
      items: (order.items ?? []) as unknown as OrderItemLike[],
      status,
    })
  );
}

type WebhookProcessingResult = {
  ok: boolean;
  duplicate: boolean;
  ignored: boolean;
  message: string;
};

function createHttpError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

function toMinorUnits(amount: number, currency: string): number {
  if (currency.toLowerCase() !== "usd") {
    throw createHttpError("Unsupported checkout currency.", 400);
  }
  return Math.round((amount + Number.EPSILON) * 100);
}

function getSessionCheckoutId(session: Stripe.Checkout.Session): string | null {
  return typeof session.id === "string" && session.id ? session.id : null;
}

function getSessionPaymentIntentId(session: Stripe.Checkout.Session): string | null {
  if (typeof session.payment_intent === "string") return session.payment_intent;
  if (
    session.payment_intent &&
    typeof session.payment_intent === "object" &&
    "id" in session.payment_intent &&
    typeof session.payment_intent.id === "string"
  ) {
    return session.payment_intent.id;
  }
  return null;
}

function getMetadataString(
  metadata: Stripe.Metadata | null | undefined,
  key: string
): string | null {
  const value = metadata?.[key];
  return typeof value === "string" && value.trim() ? value : null;
}

export function constructStripeWebhookEvent(
  rawBody: Buffer,
  signature: string
): Stripe.Event {
  const stripe = getStripeClient();
  const webhookSecret = getStripeWebhookSecret();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch {
    throw createHttpError("Invalid Stripe webhook signature.", 400);
  }

  // Test-mode only deployment: never process live-mode events.
  if (event.livemode !== false) {
    throw createHttpError("Live-mode Stripe events are not allowed.", 400);
  }

  return event;
}

async function registerEvent(
  event: Stripe.Event,
  session: Stripe.Checkout.Session
): Promise<"created" | "duplicate"> {
  try {
    await stripeWebhookEventRepository.createPending({
      provider: "STRIPE",
      stripeEventId: event.id,
      eventType: event.type,
      receivedAt: new Date(event.created * 1000),
      stripeCheckoutSessionId: getSessionCheckoutId(session),
      orderId: getMetadataString(session.metadata, "orderId"),
      paymentId: getMetadataString(session.metadata, "paymentId"),
    });
    return "created";
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return "duplicate";
    }
    throw error;
  }
}

async function handlePaidCheckoutSession(
  event: Stripe.Event,
  session: Stripe.Checkout.Session
): Promise<WebhookProcessingResult> {
  if (session.mode !== "payment") {
    return { ok: true, duplicate: false, ignored: true, message: "Ignored non-payment checkout session." };
  }

  if (session.payment_status !== "paid") {
    return { ok: true, duplicate: false, ignored: true, message: "Checkout session is not paid." };
  }

  const checkoutSessionId = getSessionCheckoutId(session);
  const metadataOrderId = getMetadataString(session.metadata, "orderId");
  const metadataPaymentId = getMetadataString(session.metadata, "paymentId");
  const paymentIntentId = getSessionPaymentIntentId(session);

  if (!checkoutSessionId || !metadataOrderId || !metadataPaymentId) {
    throw createHttpError("Webhook session is missing required identifiers.", 400);
  }

  const payment = await paymentRepository.findByStripeCheckoutSessionId(checkoutSessionId, "STRIPE");
  if (!payment) {
    throw createHttpError("Payment record not found for checkout session.", 404);
  }

  if (payment.provider !== "STRIPE") {
    throw createHttpError("Payment provider mismatch.", 400);
  }

  if (payment._id.toString() !== metadataPaymentId) {
    throw createHttpError("Payment metadata does not match stored payment record.", 400);
  }

  if (payment.orderId.toString() !== metadataOrderId) {
    throw createHttpError("Payment/order reference mismatch.", 400);
  }

  const order = await orderRepository.findById(payment.orderId.toString());
  if (!order) {
    throw createHttpError("Order record not found for payment.", 404);
  }

  if (order._id.toString() !== metadataOrderId) {
    throw createHttpError("Order metadata mismatch.", 400);
  }

  if (order.paymentId && order.paymentId.toString() !== payment._id.toString()) {
    throw createHttpError("Order is linked to a different payment.", 400);
  }

  // Amount/currency verification against stored server-calculated payment.
  const configuredCurrency = getStripeCheckoutCurrency().toLowerCase();
  const paymentCurrency = String(payment.currency).toLowerCase();
  const sessionCurrency = (session.currency ?? "").toLowerCase();
  const expectedAmountMinor = toMinorUnits(Number(payment.amount), paymentCurrency);

  if (sessionCurrency !== paymentCurrency || sessionCurrency !== configuredCurrency) {
    throw createHttpError("Payment currency mismatch.", 400);
  }

  if (session.amount_total !== expectedAmountMinor) {
    throw createHttpError("Payment amount mismatch.", 400);
  }

  // Idempotent success: already confirmed. Re-emitting is safe because notification
  // event keys are stable and duplicates are ignored at persistence time.
  if (payment.status === "SUCCEEDED" && order.paymentStatus === "PAID") {
    if (paymentIntentId && !payment.stripePaymentIntentId) {
      await paymentRepository.updateStripeIdentifiers({
        paymentId: payment._id.toString(),
        stripePaymentIntentId: paymentIntentId,
      });
    }
    await notifyPaidOrder(order);
    return { ok: true, duplicate: false, ignored: false, message: "Payment already confirmed." };
  }

  // Recovery: payment succeeded earlier but order update failed/interrupted.
  if (payment.status === "SUCCEEDED" && order.paymentStatus === "PENDING_PAYMENT") {
    const recoveredOrder = await orderRepository.transitionPaymentStatus({
      orderId: order._id.toString(),
      buyerId: order.buyerId.toString(),
      expectedStatus: "PENDING_PAYMENT",
      nextStatus: "PAID",
      paidAt: payment.paidAt ?? new Date(),
      paymentId: payment._id.toString(),
    });

    if (!recoveredOrder) {
      const latestOrder = await orderRepository.findById(order._id.toString());
      if (latestOrder?.paymentStatus === "PAID") {
        await notifyPaidOrder(order);
        return { ok: true, duplicate: false, ignored: false, message: "Payment already confirmed." };
      }
      throw new Error("Order recovery after verified payment failed.");
    }

    await notifyPaidOrder(order);
    return { ok: true, duplicate: false, ignored: false, message: "Recovered paid order after verified payment." };
  }

  // Do not downgrade/overwrite a succeeded/paid state.
  if (payment.status === "SUCCEEDED" || order.paymentStatus === "PAID") {
    throw createHttpError("Payment/order state mismatch for a paid session.", 409);
  }

  if (payment.status !== "INITIATED" && payment.status !== "PENDING") {
    throw createHttpError("Payment is not in a confirmable state.", 409);
  }

  if (order.paymentStatus !== "PENDING_PAYMENT") {
    throw createHttpError("Order is not in a confirmable state.", 409);
  }

  const verifiedAt = new Date();
  const paidAt = new Date();

  const updatedPayment = await paymentRepository.markVerifiedSucceeded({
    paymentId: payment._id.toString(),
    expectedStatus: payment.status,
    verifiedAt,
    paidAt,
    stripePaymentIntentId: paymentIntentId,
    lastProviderEventId: event.id,
    lastProviderEventType: event.type,
    lastProviderEventCreatedAt: new Date(event.created * 1000),
  });

  if (!updatedPayment) {
    // Retry-safe: if another delivery already confirmed it, treat as success.
    const latestPayment = await paymentRepository.findById(payment._id.toString());
    const latestOrder = await orderRepository.findById(order._id.toString());
    if (latestPayment?.status === "SUCCEEDED" && latestOrder?.paymentStatus === "PAID") {
      await notifyPaidOrder(order);
      return { ok: true, duplicate: false, ignored: false, message: "Payment already confirmed." };
    }
    throw createHttpError("Payment confirmation could not be applied.", 409);
  }

  const updatedOrder = await orderRepository.transitionPaymentStatus({
    orderId: order._id.toString(),
    buyerId: order.buyerId.toString(),
    expectedStatus: "PENDING_PAYMENT",
    nextStatus: "PAID",
    paidAt,
    paymentId: payment._id.toString(),
  });

  if (!updatedOrder) {
    const latestOrder = await orderRepository.findById(order._id.toString());
    if (latestOrder?.paymentStatus === "PAID") {
      await notifyPaidOrder(order);
      return { ok: true, duplicate: false, ignored: false, message: "Payment already confirmed." };
    }
    // Payment is succeeded but order not updated; leave event as FAILED so Stripe retries recovery.
    throw new Error("Order payment status update failed after verified payment.");
  }

  await notifyPaidOrder(order);
  return { ok: true, duplicate: false, ignored: false, message: "Payment verified and order marked as paid." };
}

async function handleFailedOrExpiredCheckoutSession(
  event: Stripe.Event,
  session: Stripe.Checkout.Session,
  failureStatus: "FAILED" | "CANCELLED"
): Promise<WebhookProcessingResult> {
  const checkoutSessionId = getSessionCheckoutId(session);
  const metadataOrderId = getMetadataString(session.metadata, "orderId");
  const metadataPaymentId = getMetadataString(session.metadata, "paymentId");

  if (!checkoutSessionId || !metadataOrderId || !metadataPaymentId) {
    return { ok: true, duplicate: false, ignored: true, message: "Ignored session missing identifiers." };
  }

  const payment = await paymentRepository.findByStripeCheckoutSessionId(checkoutSessionId, "STRIPE");
  if (!payment) {
    return { ok: true, duplicate: false, ignored: true, message: "Ignored unknown checkout session." };
  }

  if (payment._id.toString() !== metadataPaymentId || payment.orderId.toString() !== metadataOrderId) {
    throw createHttpError("Payment metadata mismatch.", 400);
  }

  const order = await orderRepository.findById(payment.orderId.toString());
  if (!order) {
    throw createHttpError("Order record not found for payment.", 404);
  }

  // Never downgrade a successful payment/order.
  if (payment.status === "SUCCEEDED" || order.paymentStatus === "PAID") {
    return { ok: true, duplicate: false, ignored: true, message: "Ignored late failure after successful payment." };
  }

  const targetPaymentStatus = failureStatus === "CANCELLED" ? "CANCELLED" : "FAILED";

  if (payment.status === "INITIATED" || payment.status === "PENDING") {
    const updatedPayment = await paymentRepository.transitionStatus({
      paymentId: payment._id.toString(),
      expectedStatus: payment.status,
      nextStatus: targetPaymentStatus,
      failureReason:
        event.type === "checkout.session.expired"
          ? "Checkout session expired."
          : "Checkout payment did not succeed.",
      lastProviderEventId: event.id,
      lastProviderEventType: event.type,
      lastProviderEventCreatedAt: new Date(event.created * 1000),
    });

    if (!updatedPayment) {
      const latestPayment = await paymentRepository.findById(payment._id.toString());
      if (!latestPayment) {
        throw new Error("Payment record missing during failure transition.");
      }
      if (latestPayment.status === "SUCCEEDED") {
        return { ok: true, duplicate: false, ignored: true, message: "Ignored late failure after successful payment." };
      }
      if (latestPayment.status !== targetPaymentStatus) {
        throw new Error("Payment failure transition could not be applied.");
      }
      // Already in target failure state; continue to ensure order transition.
    }
  } else if (payment.status !== targetPaymentStatus) {
    // Unexpected non-success, non-target state (e.g. EXPIRED/FAILED mismatch) - do not guess.
    throw createHttpError("Payment is not in a failure-transitionable state.", 409);
  }

  if (order.paymentStatus === "PENDING_PAYMENT") {
    const updatedOrder = await orderRepository.transitionPaymentStatus({
      orderId: order._id.toString(),
      buyerId: order.buyerId.toString(),
      expectedStatus: "PENDING_PAYMENT",
      nextStatus: failureStatus,
      paidAt: null,
      paymentId: payment._id.toString(),
    });

    if (!updatedOrder) {
      const latestOrder = await orderRepository.findById(order._id.toString());
      if (!latestOrder) {
        throw new Error("Order record missing during failure transition.");
      }
      if (latestOrder.paymentStatus === "PAID") {
        return { ok: true, duplicate: false, ignored: true, message: "Ignored late failure after successful payment." };
      }
      if (latestOrder.paymentStatus === failureStatus) {
        // Already in expected target state.
      } else {
        // Payment may already be failed/cancelled; keep event retryable so order can be reconciled.
        throw new Error("Order failure transition could not be applied.");
      }
    }
  } else if (order.paymentStatus === failureStatus) {
    // Already in expected target state.
  } else {
    throw createHttpError("Order is not in a failure-transitionable state.", 409);
  }

  await notifyFailedOrder(order, failureStatus);
  return { ok: true, duplicate: false, ignored: false, message: "Checkout failure/expiration processed." };
}

async function processCheckoutEvent(event: Stripe.Event): Promise<WebhookProcessingResult> {
  if (
    event.type !== "checkout.session.completed" &&
    event.type !== "checkout.session.async_payment_succeeded" &&
    event.type !== "checkout.session.async_payment_failed" &&
    event.type !== "checkout.session.expired"
  ) {
    return { ok: true, duplicate: false, ignored: true, message: "Event type ignored." };
  }

  const session = event.data.object as Stripe.Checkout.Session;
  const registration = await registerEvent(event, session);
  if (registration === "duplicate") {
    const existing = await stripeWebhookEventRepository.findByProviderEventId("STRIPE", event.id);
    if (existing?.status === "PROCESSED") {
      return { ok: true, duplicate: true, ignored: false, message: "Duplicate event already processed." };
    }
    // PENDING/FAILED/PROCESSING will be handled by claim/re-read below.
  }

  const processingToken = crypto.randomUUID();
  const claimed = await stripeWebhookEventRepository.claimForProcessing({
    provider: "STRIPE",
    stripeEventId: event.id,
    processingToken,
    leaseMs: WEBHOOK_PROCESSING_LEASE_MS,
  });

  if (!claimed) {
    const existing = await stripeWebhookEventRepository.findByProviderEventId("STRIPE", event.id);
    if (existing?.status === "PROCESSED") {
      return { ok: true, duplicate: true, ignored: false, message: "Duplicate event already processed." };
    }
    if (existing?.status === "PROCESSING") {
      // Recent lease owned by another worker/crash window not yet stale: ask Stripe to retry.
      throw new Error("Webhook event is currently being processed.");
    }
    // Ambiguous race (e.g. pending/failed changed between checks): do not ack as processed.
    throw new Error("Webhook event could not be claimed for processing.");
  }

  try {
    let result: WebhookProcessingResult;
    if (
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      // Canonical success confirmation only when session is actually paid.
      if (session.payment_status === "paid") {
        result = await handlePaidCheckoutSession(event, session);
      } else {
        result = {
          ok: true,
          duplicate: false,
          ignored: true,
          message: "Checkout completed but payment not confirmed as paid.",
        };
      }
    } else if (event.type === "checkout.session.async_payment_failed") {
      result = await handleFailedOrExpiredCheckoutSession(event, session, "FAILED");
    } else {
      result = await handleFailedOrExpiredCheckoutSession(event, session, "CANCELLED");
    }

    const marked = await stripeWebhookEventRepository.markProcessed({
      provider: "STRIPE",
      stripeEventId: event.id,
      processingToken,
      processedAt: new Date(),
    });
    if (!marked) {
      // Lost lease/token ownership (stale worker) or unexpected state.
      throw new Error("Webhook event processing lease was lost before completion.");
    }

    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Webhook processing failed.";
    await stripeWebhookEventRepository
      .markFailed({
        provider: "STRIPE",
        stripeEventId: event.id,
        processingToken,
        failureMessage: message,
      })
      .catch(() => undefined);
    await safeNotify("webhook processing failure alert", () =>
      notifySystemAlert({
        eventId: event.id,
        eventType: event.type,
        errorMessage: message,
      })
    );
    throw error;
  }
}

export async function processStripeWebhook(
  rawBody: Buffer,
  signature: string
): Promise<WebhookProcessingResult> {
  const event = constructStripeWebhookEvent(rawBody, signature);
  return processCheckoutEvent(event);
}
