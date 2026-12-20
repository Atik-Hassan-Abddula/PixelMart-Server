import { z } from "zod";

export const recommendationRequestSchema = z.object({
  query: z.string().trim().min(3, "Query must be at least 3 characters.").max(300, "Query cannot exceed 300 characters."),
  limit: z.number().int().min(1).max(6).optional(),
}).strict();

export type RecommendationRequestInput = z.infer<typeof recommendationRequestSchema>;
