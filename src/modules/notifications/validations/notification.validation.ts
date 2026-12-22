import { z } from "zod";
import mongoose from "mongoose";

const objectId = z.string().refine((v) => mongoose.isValidObjectId(v), "Invalid ID.");

export const notificationListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(50).optional().default(20),
  })
  .strict();

export const notificationIdParamSchema = z
  .object({
    id: objectId,
  })
  .strict();

export type NotificationListQuery = z.infer<typeof notificationListQuerySchema>;
