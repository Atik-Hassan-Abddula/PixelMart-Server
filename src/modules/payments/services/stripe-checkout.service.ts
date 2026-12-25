import crypto from "node:crypto";
import mongoose from "mongoose";
import type Stripe from "stripe";
import { getStripeCheckoutCurrency, getStripeCheckoutUrls, getStripeClient } from "../../../config/stripe.js";
import { productRepository } from "../../products/repositories/product.repository.js";
import { orderRepository } from "../../orders/repositories/order.repository.js";
import { paymentRepository } from "../repositories/payment.repository.js";
import { safeNotify } from "../../notifications/services/notification.service.js";
import { notifyOrderPlaced } from "../../notifications/services/notification.events.js";
import type { CreateCheckoutInput } from "../validations/payment.validation.js";

interface ApprovedProduct {
  _id: { toString(): string };
  name: string;
  categoryId: { toString(): string };
  thumbnailFileId?: { toString(): string } | null;
  digitalFileId: { toString(): string };
  regularPrice: number;
  discountPrice?: number | null;
  sellerId: { toString(): string };
  status: string;
}

interface CheckoutResult {
  orderId: string;
  paymentId: string;
  checkoutSessionId: string;
  checkoutUrl: string;
  reused: boolean;
}

function createHttpError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}

function normalizeCurrency(currency: string): string {
  return currency.trim().toLowerCase();
}

function toMinorUnits(amount: number, currency: string): number {
  // PixelMart product prices are plain decimal numbers (USD-style). For USD
  // (zero-decimal not applicable) Stripe expects integer cents.
  if (normalizeCurrency(currency) !== "usd") {
    throw createHttpError("Unsupported checkout currency.", 400);
  }

  const cents = Math.round((amount + Number.EPSILON) * 100);
  if (!Number.isSafeInteger(cents) || cents <= 0) {
    throw createHttpError("Invalid checkout amount.", 400);
  }

  // Stripe USD minimum is 50 cents.
  if (cents < 50) {
    throw createHttpError("Checkout amount is below the minimum allowed by Stripe.", 400);
  }

  return cents;
}

function computeEffectivePrice(product: ApprovedProduct): number {
  const effective = product.discountPrice ?? product.regularPrice;
  if (!Number.isFinite(effective) || effective <= 0) {
    throw createHttpError("Product pricing is invalid.", 400);
  }
  if (
    product.discountPrice != null &&
    (!Number.isFinite(product.discountPrice) ||
      product.discountPrice <= 0 ||
      product.discountPrice >= product.regularPrice)
  ) {
    throw createHttpError("Product pricing is invalid.", 400);
  }
  return effective;
}

function buildIdempotencyKey(buyerId: string, raw?: string): string {
  if (raw && raw.trim()) {
    return raw.trim().slice(0, 128);
  }
  return crypto.randomUUID();
}

async function getReusableCheckout(
  buyerId: string,
  checkoutIdempotencyKey: string
): Promise<CheckoutResult | null> {
  const existingOrder = await orderRepository.findByBuyerAndCheckoutIdempotencyKey(
    buyerId,
    checkoutIdempotencyKey
  );

  if (!existingOrder) return null;

  if (existingOrder.paymentStatus === "PAID") {
    throw createHttpError("This checkout has already been paid.", 409);
  }

  if (existingOrder.paymentStatus === "CANCELLED") {
    throw createHttpError("This checkout was cancelled. Please start a new checkout.", 409);
  }

  if (!existingOrder.paymentId) {
    // Incomplete prior attempt (order created but payment link missing). Allow a fresh attempt
    // by asking client to use a new idempotency key.
    throw createHttpError("Previous checkout attempt is incomplete. Please retry with a new idempotency key.", 409);
  }

  const payment = await paymentRepository.findById(existingOrder.paymentId.toString());
  if (!payment) {
    throw createHttpError("Existing checkout payment record was not found.", 409);
  }

  if (payment.status === "SUCCEEDED") {
    throw createHttpError("This checkout has already been paid.", 409);
  }

  if (
    payment.stripeCheckoutSessionId &&
    (payment.status === "INITIATED" || payment.status === "PENDING")
  ) {
    const stripe = getStripeClient();
    try {
      const session = await stripe.checkout.sessions.retrieve(payment.stripeCheckoutSessionId);

      if (session.url && session.status === "open") {
        // Never mark as paid from session retrieval; webhook/verification handles that.
        return {
          orderId: existingOrder._id.toString(),
          paymentId: payment._id.toString(),
          checkoutSessionId: session.id,
          checkoutUrl: session.url,
          reused: true,
        };
      }
    } catch {
      throw createHttpError("Unable to retrieve existing checkout session.", 502);
    }
  }

  throw createHttpError(
    "A checkout attempt already exists for this idempotency key. Use a new idempotency key to retry.",
    409
  );
}

export async function createStripeCheckoutSession(
  buyerId: string,
  input: CreateCheckoutInput
): Promise<CheckoutResult> {
  if (!mongoose.isValidObjectId(buyerId)) {
    throw createHttpError("Authentication required.", 401);
  }

  const configuredCurrency = getStripeCheckoutCurrency();
  const requestedCurrency = normalizeCurrency(input.currency ?? configuredCurrency);
  if (requestedCurrency !== configuredCurrency) {
    throw createHttpError("Unsupported checkout currency.", 400);
  }

  // Enforce configured currency (default USD) and do not silently convert.
  if (configuredCurrency !== "usd") {
    throw createHttpError("Checkout currency is not supported by current pricing configuration.", 400);
  }

  const checkoutIdempotencyKey = buildIdempotencyKey(buyerId, input.checkoutIdempotencyKey);

  const reusable = await getReusableCheckout(buyerId, checkoutIdempotencyKey);
  if (reusable) return reusable;

  const uniqueProductIds = [...new Set(input.items.map((i) => i.productId))];
  const products = (await productRepository.findApprovedByIds(uniqueProductIds)) as unknown as ApprovedProduct[];

  const productsById = new Map(products.map((p) => [p._id.toString(), p]));
  const missingOrInvalid = uniqueProductIds.filter((id) => !productsById.has(id));
  if (missingOrInvalid.length > 0) {
    throw createHttpError(
      "One or more products are unavailable for checkout. Only approved products can be purchased.",
      400
    );
  }

  // Build immutable snapshots and server-calculated totals.
  const orderItems = input.items.map((item) => {
    const product = productsById.get(item.productId);
    if (!product || product.status !== "APPROVED") {
      throw createHttpError("One or more products are unavailable for checkout.", 400);
    }

    const effectivePrice = computeEffectivePrice(product);
    const lineTotal = effectivePrice * item.quantity;
    toMinorUnits(lineTotal, configuredCurrency); // validates amount constraints

    if (!product.digitalFileId) {
      throw createHttpError("Product digital file is unavailable for checkout.", 400);
    }

    return {
      productId: product._id.toString(),
      sellerId: product.sellerId.toString(),
      productNameSnapshot: product.name,
      categoryId: product.categoryId?.toString() ?? null,
      thumbnailFileId: product.thumbnailFileId?.toString() ?? null,
      digitalFileId: product.digitalFileId.toString(),
      unitPrice: product.regularPrice,
      discountPrice: product.discountPrice ?? null,
      effectivePrice,
      quantity: item.quantity,
      lineTotal,
    };
  });

  const subtotal = orderItems.reduce((sum, item) => sum + item.lineTotal, 0);
  const total = subtotal;
  const totalMinorUnits = toMinorUnits(total, configuredCurrency);

  // Guard: ensure per-line minor-unit sum matches total minor units.
  const lineMinorSum = orderItems.reduce(
    (sum, item) => sum + toMinorUnits(item.lineTotal, configuredCurrency),
    0
  );
  if (lineMinorSum !== totalMinorUnits) {
    throw createHttpError("Checkout amount calculation is invalid.", 400);
  }

  let order;
  try {
    order = await orderRepository.create({
      buyerId,
      items: orderItems,
      subtotal,
      total,
      currency: configuredCurrency.toUpperCase(),
      paymentStatus: "PENDING_PAYMENT",
      checkoutIdempotencyKey,
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: unknown }).code === 11000
    ) {
      const reused = await getReusableCheckout(buyerId, checkoutIdempotencyKey);
      if (reused) return reused;
      throw createHttpError("A checkout attempt already exists for this request.", 409);
    }
    throw error;
  }

  let payment;
  try {
    payment = await paymentRepository.create({
      orderId: order._id.toString(),
      buyerId,
      provider: "STRIPE",
      amount: total,
      currency: configuredCurrency.toUpperCase(),
      status: "INITIATED",
      metadata: {
        orderId: order._id.toString(),
        buyerId,
      },
    });
  } catch (error) {
    // Compensate order if payment record creation fails.
    await orderRepository.transitionPaymentStatus({
      orderId: order._id.toString(),
      buyerId,
      expectedStatus: "PENDING_PAYMENT",
      nextStatus: "FAILED",
      paidAt: null,
    }).catch(() => undefined);
    throw error;
  }

  await orderRepository.linkPayment({
    orderId: order._id.toString(),
    buyerId,
    paymentId: payment._id.toString(),
    expectedPaymentStatus: "PENDING_PAYMENT",
  });

  const stripe = getStripeClient();
  const { successUrl, cancelUrl } = getStripeCheckoutUrls();

  let session: Stripe.Checkout.Session;
  try {
    session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        client_reference_id: order._id.toString(),
        line_items: orderItems.map((item) => ({
          quantity: item.quantity,
          price_data: {
            currency: configuredCurrency,
            unit_amount: toMinorUnits(item.effectivePrice, configuredCurrency),
            product_data: {
              name: item.productNameSnapshot,
              metadata: {
                productId: item.productId,
                sellerId: item.sellerId,
              },
            },
          },
        })),
        metadata: {
          orderId: order._id.toString(),
          paymentId: payment._id.toString(),
          buyerId,
        },
        payment_intent_data: {
          metadata: {
            orderId: order._id.toString(),
            paymentId: payment._id.toString(),
            buyerId,
          },
        },
        success_url: successUrl,
        cancel_url: cancelUrl,
      },
      {
        idempotencyKey: `pixelmart_checkout_${payment._id.toString()}`,
      }
    );
  } catch (error) {
    await paymentRepository.transitionStatus({
      paymentId: payment._id.toString(),
      expectedStatus: "INITIATED",
      nextStatus: "FAILED",
      failureReason: "Stripe checkout session creation failed.",
    }).catch(() => undefined);
    await orderRepository.transitionPaymentStatus({
      orderId: order._id.toString(),
      buyerId,
      expectedStatus: "PENDING_PAYMENT",
      nextStatus: "FAILED",
      paidAt: null,
    }).catch(() => undefined);

    if (error && typeof error === "object" && "type" in error) {
      throw createHttpError("Unable to create Stripe checkout session.", 502);
    }
    throw error;
  }

  if (!session.url || !session.id) {
    await paymentRepository.transitionStatus({
      paymentId: payment._id.toString(),
      expectedStatus: "INITIATED",
      nextStatus: "FAILED",
      failureReason: "Stripe checkout session did not return a URL.",
    }).catch(() => undefined);
    throw createHttpError("Unable to create checkout session.", 502);
  }

  await paymentRepository.updateStripeIdentifiers({
    paymentId: payment._id.toString(),
    stripeCheckoutSessionId: session.id,
    ...(session.payment_intent && typeof session.payment_intent === "string"
      ? { stripePaymentIntentId: session.payment_intent }
      : {}),
  });

  await paymentRepository.transitionStatus({
    paymentId: payment._id.toString(),
    expectedStatus: "INITIATED",
    nextStatus: "PENDING",
  });

  await safeNotify("order placed notifications", () =>
    notifyOrderPlaced({
      orderId: order._id.toString(),
      buyerId,
      items: orderItems,
    })
  );

  return {
    orderId: order._id.toString(),
    paymentId: payment._id.toString(),
    checkoutSessionId: session.id,
    checkoutUrl: session.url,
    reused: false,
  };
}
