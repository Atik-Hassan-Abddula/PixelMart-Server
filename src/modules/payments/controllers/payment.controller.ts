import type { RequestHandler } from "express";
import { sendResponse } from "../../../utils/api-response.js";
import { createStripeCheckoutSession } from "../services/stripe-checkout.service.js";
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
