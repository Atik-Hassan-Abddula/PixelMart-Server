import { z } from "zod";

export const recommendationRequestSchema = z.object({
  query: z.string().trim().min(3, "Query must be at least 3 characters.").max(300, "Query cannot exceed 300 characters."),
  limit: z.number().int().min(1).max(6).optional(),
}).strict();

export type RecommendationRequestInput = z.infer<typeof recommendationRequestSchema>;

export const chatRequestSchema = z.object({
  conversationId: z.string().trim().min(1).optional(),
  message: z.string().trim().min(1, "Message is required.").max(4000, "Message cannot exceed 4000 characters."),
}).strict();

export const renameConversationSchema = z.object({
  title: z.string().trim().min(1, "Title is required.").max(120, "Title cannot exceed 120 characters."),
}).strict();

export type ChatRequestInput = z.infer<typeof chatRequestSchema>;
