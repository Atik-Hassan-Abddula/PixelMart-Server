import { z } from "zod";
import {
  ORDER_CURRENCY_CODE_PATTERN,
  ORDER_MAX_ITEMS,
  ORDER_MAX_QUANTITY,
  ORDER_MIN_QUANTITY,
} from "../types/order.constants.js";
import { ORDER_PAYMENT_STATUSES } from "../types/order-status.js";

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-f0-9]{24}$/i, "Invalid ID.");

const currencySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(ORDER_CURRENCY_CODE_PATTERN, "Currency must be a 3-letter ISO code.");

const orderItemInputSchema = z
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

// Client-facing checkout/order creation input. Prices, buyerId, sellerId,
// payment status, totals, and paid/payment references are server-controlled.
export const createOrderSchema = z
  .object({
    items: z
      .array(orderItemInputSchema)
      .min(1, "At least one product is required.")
      .max(ORDER_MAX_ITEMS, `An order can contain at most ${ORDER_MAX_ITEMS} items.`),
    currency: currencySchema.optional(),
    checkoutIdempotencyKey: z.string().trim().min(1).max(128).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const ids = data.items.map((item) => item.productId.toLowerCase());
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({
        code: "custom",
        path: ["items"],
        message: "Duplicate products are not allowed in the same order.",
      });
    }
  });

export type CreateOrderInput = z.infer<typeof createOrderSchema>;

export const orderPaymentStatusSchema = z.enum(ORDER_PAYMENT_STATUSES);

export const orderIdParamSchema = z
  .object({
    id: objectIdSchema,
  })
  .strict();

export type OrderIdParams = z.infer<typeof orderIdParamSchema>;
