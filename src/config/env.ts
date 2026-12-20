import "dotenv/config";

const parsedPort = Number(process.env.PORT ?? 5000);
const jwtSecret = process.env.JWT_SECRET;
const betterAuthSecret = process.env.BETTER_AUTH_SECRET;

if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error(
    "JWT_SECRET is missing or too short. Please provide a secret with at least 32 characters."
  );
}

if (!betterAuthSecret || betterAuthSecret.length < 32) {
  throw new Error(
    "BETTER_AUTH_SECRET is missing or too short. Please provide a secret with at least 32 characters."
  );
}

export const env = {
  NODE_ENV: process.env.NODE_ENV ?? "development",
  PORT:
    Number.isInteger(parsedPort) &&
    parsedPort > 0 &&
    parsedPort <= 65535
      ? parsedPort
      : 5000,
  CLIENT_URL: process.env.CLIENT_URL ?? "http://localhost:3000",
  // Database mode is explicit and separate from NODE_ENV.
  // normal => use MONGODB_URI (existing behavior)
  // test   => use MONGODB_URI_TEST (must target pixelmart_test only)
  PIXELMART_DB_MODE: process.env.PIXELMART_DB_MODE ?? "normal",
  MONGODB_URI: process.env.MONGODB_URI ?? "",
  MONGODB_URI_TEST: process.env.MONGODB_URI_TEST ?? "",
  BETTER_AUTH_SECRET: betterAuthSecret,
  BETTER_AUTH_URL: process.env.BETTER_AUTH_URL ?? "http://localhost:5000",
  JWT_SECRET: jwtSecret,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN ?? "1d",
  // Stripe (lazy-validated in Stripe config/service; do not log values)
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY ?? "",
  STRIPE_API_VERSION: process.env.STRIPE_API_VERSION ?? "",
  STRIPE_CHECKOUT_CURRENCY: (process.env.STRIPE_CHECKOUT_CURRENCY ?? "USD").toUpperCase(),
  STRIPE_CHECKOUT_SUCCESS_URL:
    process.env.STRIPE_CHECKOUT_SUCCESS_URL ?? "",
  STRIPE_CHECKOUT_CANCEL_URL:
    process.env.STRIPE_CHECKOUT_CANCEL_URL ?? "",
  STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET ?? "",
  // Google OAuth (optional; enables Better Auth Google social sign-in when both are set)
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID ?? "",
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET ?? "",
  // AI recommendations/chat (optional; server-side only, never exposed to client)
  GROQ_API_KEY: process.env.GROQ_API_KEY ?? "",
  // Default is a currently available Groq text model (verified via Groq models API); can be overridden by GROQ_MODEL.
  GROQ_MODEL: process.env.GROQ_MODEL ?? "qwen/qwen3.8-27b",
};
