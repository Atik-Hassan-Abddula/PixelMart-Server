import express from "express";
import cors from "cors";
import { toNodeHandler } from "better-auth/node";
import { env } from "./config/env.js";
import { getAuth } from "./config/auth.js";
import apiRoutes from "./routes/index.js";
import stripeWebhookRoutes from "./modules/payments/routes/stripe-webhook.route.js";
import { notFoundHandler } from "./middlewares/not-found.js";
import { globalErrorHandler } from "./middlewares/global-error.js";
import { ensureDbConnection } from "./middlewares/ensure-db-connection.js";

const app = express();

app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  })
);

// Stripe webhook needs the original raw body for signature verification.
// Mount only this route before JSON parsing. DB must be ready for webhook processing.
app.use("/api/webhooks", ensureDbConnection, stripeWebhookRoutes);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

app.get("/", (_req, res) => {
  res.json({
    success: true,
    message: "Welcome to PixelMart API",
  });
});

// Ensure MongoDB is initialized before database-dependent API/auth handlers (serverless-safe).
app.use("/api", ensureDbConnection);
app.use("/api", apiRoutes);

// Better Auth handler (lazy init - getAuth() must run only after connectDB()).
// Mounted after legacy /api routes so existing /api/auth/register|login|me keep working.
app.use("/api/auth", (req, res, next) => {
  void toNodeHandler(getAuth())(req, res).catch(next);
});

// Handle unknown routes
app.use(notFoundHandler);

// Handle application errors
app.use(globalErrorHandler);

export default app;
