import mongoose from "mongoose";
import { paymentRepository } from "../repositories/payment.repository.js";
import { orderRepository } from "../../orders/repositories/order.repository.js";

function createHttpError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}

export type CheckoutSessionVerificationResult = {
  orderId: string;
  paymentId: string;
  checkoutSessionId: string;
  paymentStatus: string;
  orderPaymentStatus: string;
  paid: boolean;
  paidAt: string | null;
};

export async function getCheckoutSessionVerification(
  buyerId: string,
  sessionId: string
): Promise<CheckoutSessionVerificationResult> {
  if (!mongoose.isValidObjectId(buyerId)) {
    throw createHttpError("Authentication required.", 401);
  }

  const normalizedSessionId = sessionId.trim();
  if (!normalizedSessionId || normalizedSessionId.length > 255) {
    throw createHttpError("A valid checkout session ID is required.", 400);
  }

  const payment = await paymentRepository.findByStripeCheckoutSessionIdForBuyer({
    stripeCheckoutSessionId: normalizedSessionId,
    buyerId,
  });

  if (!payment) {
    throw createHttpError("Checkout session was not found.", 404);
  }

  const order = await orderRepository.findByIdAndBuyerId(
    payment.orderId.toString(),
    buyerId
  );

  if (!order) {
    throw createHttpError("Order for this checkout session was not found.", 404);
  }

  const paid = payment.status === "SUCCEEDED" && order.paymentStatus === "PAID";

  return {
    orderId: order._id.toString(),
    paymentId: payment._id.toString(),
    checkoutSessionId: normalizedSessionId,
    paymentStatus: payment.status,
    orderPaymentStatus: order.paymentStatus,
    paid,
    paidAt: payment.paidAt ? new Date(payment.paidAt).toISOString() : null,
  };
}
