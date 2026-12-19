import Stripe from "stripe";
import { env } from "./env.js";

let stripeClient: Stripe | null = null;

function createConfigError(message: string): Error & { statusCode: number } {
  return Object.assign(new Error(message), { statusCode: 503 });
}

export function validateStripeSecretKey(rawKey: string): string {
  const key = rawKey.trim();

  if (!key) {
    throw createConfigError("Payment service is not configured.");
  }

  // Test mode only. Never allow live secret keys.
  if (key.startsWith("sk_live_") || key.startsWith("rk_live_")) {
    throw createConfigError("Payment service configuration is invalid.");
  }

  // Allow Stripe standard test secret keys and restricted test keys.
  if (key.startsWith("sk_test_") || key.startsWith("rk_test_")) {
    return key;
  }

  throw createConfigError("Payment service configuration is invalid.");
}

function getRequiredStripeSecretKey(): string {
  return validateStripeSecretKey(env.STRIPE_SECRET_KEY);
}

export function getStripeClient(): Stripe {
  if (stripeClient) {
    return stripeClient;
  }

  const apiKey = getRequiredStripeSecretKey();

  // Use SDK pinned API version by default for compatibility.
  // If STRIPE_API_VERSION is explicitly set, pass it through.
  const apiVersion = env.STRIPE_API_VERSION.trim();

  if (apiVersion) {
    stripeClient = new Stripe(apiKey, {
      apiVersion: apiVersion as unknown as Stripe.LatestApiVersion,
    });
  } else {
    stripeClient = new Stripe(apiKey);
  }

  return stripeClient;
}

export function getStripeCheckoutCurrency(): string {
  const currency = env.STRIPE_CHECKOUT_CURRENCY.trim().toLowerCase();

  if (!/^[a-z]{3}$/.test(currency)) {
    throw new Error("Stripe checkout currency configuration is invalid.");
  }

  return currency;
}

export function getStripeCheckoutUrls(): { successUrl: string; cancelUrl: string } {
  const successUrl =
    env.STRIPE_CHECKOUT_SUCCESS_URL.trim() ||
    `${env.CLIENT_URL.replace(/\/$/, "")}/checkout/success?session_id={CHECKOUT_SESSION_ID}`;
  const cancelUrl =
    env.STRIPE_CHECKOUT_CANCEL_URL.trim() ||
    `${env.CLIENT_URL.replace(/\/$/, "")}/checkout/cancel`;

  // Basic safety: only allow http(s) URLs.
  for (const [name, value] of [
    ["success", successUrl],
    ["cancel", cancelUrl],
  ] as const) {
    let parsed: URL;
    try {
      parsed = new URL(value);
    } catch {
      throw new Error(`Stripe ${name} URL configuration is invalid.`);
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error(`Stripe ${name} URL configuration is invalid.`);
    }
  }

  return { successUrl, cancelUrl };
}

export function getStripeWebhookSecret(): string {
  const secret = env.STRIPE_WEBHOOK_SECRET.trim();

  if (!secret) {
    throw createConfigError("Payment webhook service is not configured.");
  }

  // Stripe webhook secrets are endpoint secrets; reject obviously invalid live markers if present.
  // (Stripe webhook secrets typically start with whsec_.)
  if (!secret.startsWith("whsec_")) {
    throw createConfigError("Payment webhook service configuration is invalid.");
  }

  return secret;
}
