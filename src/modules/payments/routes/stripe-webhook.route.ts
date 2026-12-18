import express, { Router } from "express";
import { stripeWebhookController } from "../controllers/stripe-webhook.controller.js";

const router = Router();

// Raw body is required for Stripe signature verification.
// This route must be mounted before express.json().
router.post(
  "/stripe",
  express.raw({ type: "application/json", limit: "1mb" }),
  stripeWebhookController
);

export default router;
