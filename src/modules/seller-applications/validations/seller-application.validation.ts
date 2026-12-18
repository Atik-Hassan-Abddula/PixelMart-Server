import { z } from "zod";

export const createSellerApplicationSchema = z
  .object({
    storeName: z
      .string()
      .trim()
      .min(1, "Store name is required.")
      .max(100, "Store name cannot exceed 100 characters."),

    storeDescription: z
      .string()
      .trim()
      .min(1, "Store description is required.")
      .max(1000, "Store description cannot exceed 1000 characters."),
  })
  .strict();

export type CreateSellerApplicationInput = z.infer<
  typeof createSellerApplicationSchema
>;
