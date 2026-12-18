import { z } from "zod";
import { PAYMENT_PROVIDERS, PAYMENT_CURRENCY_CODE_PATTERN } from "../types/payment.constants.js";
import { PAYMENT_STATUSES } from "../types/payment-status.js";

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
