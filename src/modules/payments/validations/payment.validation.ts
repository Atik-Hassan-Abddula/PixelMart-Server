import { z } from "zod";
import { PAYMENT_PROVIDERS, PAYMENT_CURRENCY_CODE_PATTERN } from "../types/payment.constants.js";
import { PAYMENT_STATUSES } from "../types/payment-status.js";
import { ORDER_MAX_QUANTITY, ORDER_MIN_QUANTITY } from "../../orders/types/order.constants.js";

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-f0-9]{24}$/i, "Invalid ID.");

// Server/internal creation payload shape (not client-controlled). Used for
// service-level validation when creating payment records.
export const createPaymentRecordSchema = z
  .object({
    orderId: objectIdSchema,
    buyerId: objectIdSchema,
    provider: z.enum(PAYMENT_PROVIDERS).default("STRIPE"),
    stripeCheckoutSessionId: z.string().trim().min(1).max(255).optional(),
    stripePaymentIntentId: z.string().trim().min(1).max(255).optional(),
    amount: z.number().finite().positive(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(PAYMENT_CURRENCY_CODE_PATTERN, "Currency must be a 3-letter ISO code.")
      .optional(),
    status: z.enum(PAYMENT_STATUSES).optional(),
    metadata: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
  })
  .strict();

export type CreatePaymentRecordInput = z.infer<typeof createPaymentRecordSchema>;

// Client-facing request to initiate checkout for an existing order.
// No buyerId, amount, currency, status, provider IDs, or verification fields.
export const initiatePaymentSchema = z
  .object({
    orderId: objectIdSchema,
  })
  .strict();

export type InitiatePaymentInput = z.infer<typeof initiatePaymentSchema>;

const checkoutItemSchema = z
  .object({
    productId: objectIdSchema,
    quantity: z
      .number()
      .int("Quantity must be a whole number.")
      .min(ORDER_MIN_QUANTITY, "Quantity must be at least 1.")
      .max(ORDER_MAX_QUANTITY, `Quantity cannot exceed ${ORDER_MAX_QUANTITY}.`)
      .optional()
      .default(ORDER_MIN_QUANTITY),
  })
  .strict();

// Client-facing Stripe Checkout creation request.
// Accepts only product IDs (+ fixed digital quantity) and optional currency.
// Buyer identity, prices, seller IDs, discounts, totals are server-controlled.
export const createCheckoutSchema = z
  .object({
    items: z.array(checkoutItemSchema).min(1, "At least one product is required.").max(20, "An order can contain at most 20 items."),
    currency: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z]{3}$/, "Currency must be a 3-letter ISO code.")
      .optional(),
    checkoutIdempotencyKey: z.string().trim().min(1).max(128).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const ids = data.items.map((item) => item.productId.toLowerCase());
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({
        code: "custom",
        path: ["items"],
        message: "Duplicate products are not allowed in the same checkout.",
      });
    }
  });

export type CreateCheckoutInput = z.infer<typeof createCheckoutSchema>;
