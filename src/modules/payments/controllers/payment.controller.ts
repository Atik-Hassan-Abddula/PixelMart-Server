import type { RequestHandler } from "express";
import { sendResponse } from "../../../utils/api-response.js";
import { createStripeCheckoutSession } from "../services/stripe-checkout.service.js";
import { getCheckoutSessionVerification } from "../services/stripe-checkout-verification.service.js";
import type { CreateCheckoutInput } from "../validations/payment.validation.js";

export const createCheckoutSessionController: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const result = await createStripeCheckoutSession(
      req.user.id,
      req.body as CreateCheckoutInput
    );

    return sendResponse(res, 201, {
      success: true,
      message: result.reused
        ? "Existing checkout session retrieved successfully."
        : "Checkout session created successfully.",
      data: {
        orderId: result.orderId,
        paymentId: result.paymentId,
        checkoutSessionId: result.checkoutSessionId,
        checkoutUrl: result.checkoutUrl,
        reused: result.reused,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getCheckoutSessionVerificationController: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const sessionId = typeof req.query.session_id === "string" ? req.query.session_id : "";
    const result = await getCheckoutSessionVerification(req.user.id, sessionId);

    return sendResponse(res, 200, {
      success: true,
      message: result.paid
        ? "Payment verified successfully."
        : "Payment is not confirmed yet.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
