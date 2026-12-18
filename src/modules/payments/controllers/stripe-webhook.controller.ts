import type { RequestHandler } from "express";
import { processStripeWebhook } from "../services/stripe-webhook.service.js";

function getStripeSignatureHeader(req: { headers: Record<string, unknown> }): string | null {
  const header = req.headers["stripe-signature"];
  if (typeof header === "string" && header.trim()) return header;
  if (Array.isArray(header) && typeof header[0] === "string" && header[0].trim()) return header[0];
  return null;
}

export const stripeWebhookController: RequestHandler = async (req, res) => {
  const signature = getStripeSignatureHeader(req as unknown as { headers: Record<string, unknown> });
  if (!signature) {
    return res.status(400).json({ success: false, message: "Missing Stripe signature." });
  }

  const rawBody = req.body;
  if (!Buffer.isBuffer(rawBody)) {
    return res.status(400).json({
      success: false,
      message: "Invalid webhook payload format.",
    });
  }

  try {
    const result = await processStripeWebhook(rawBody, signature);

    return res.status(200).json({
      success: true,
      message: result.message,
      data: {
        duplicate: result.duplicate,
        ignored: result.ignored,
      },
    });
  } catch (error) {
    const statusCode =
      typeof error === "object" &&
      error !== null &&
      "statusCode" in error &&
      typeof (error as { statusCode?: unknown }).statusCode === "number"
        ? ((error as { statusCode: number }).statusCode)
        : 500;

    const message =
      statusCode >= 500
        ? "Webhook processing failed."
        : error instanceof Error && error.message
          ? error.message
          : "Invalid webhook request.";

    if (statusCode >= 500) {
      console.error("Stripe webhook processing error.");
    }

    return res.status(statusCode).json({
      success: false,
      message,
    });
  }
};
