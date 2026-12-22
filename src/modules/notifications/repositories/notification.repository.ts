import mongoose from "mongoose";
import { Notification } from "../models/notification.model.js";
import type { NotificationListFilters, NotificationType } from "../types/notification.types.js";

function isValidObjectId(id: string): boolean {
  return mongoose.isValidObjectId(id);
}

export interface NotificationCreateInput {
  recipientUserId: string;
  actorUserId: string;
  productId: string;
  type: NotificationType;
  title: string;
  message: string;
  productNameSnapshot: string;
  eventKey: string;
}

export const notificationRepository = {
  async createManyIgnoreDuplicates(items: NotificationCreateInput[]) {
    if (items.length === 0) return { createdCount: 0 };
    const docs = items
      .filter((i) => isValidObjectId(i.recipientUserId) && isValidObjectId(i.actorUserId) && isValidObjectId(i.productId))
      .map((i) => ({
        recipientUserId: i.recipientUserId,
        actorUserId: i.actorUserId,
        productId: i.productId,
        type: i.type,
        title: i.title,
        message: i.message,
        productNameSnapshot: i.productNameSnapshot,
        eventKey: i.eventKey,
        isRead: false,
        readAt: null,
      }));
    if (docs.length === 0) return { createdCount: 0 };
    try {
      const result = await Notification.insertMany(docs, { ordered: false });
      return { createdCount: result.length };
    } catch (error) {
      // Duplicate key errors are expected when the same update event is processed again.
      const err = error as { writeErrors?: Array<{ code?: number }>; code?: number; result?: { insertedCount?: number } };
      const writeErrors = Array.isArray(err.writeErrors) ? err.writeErrors : [];
      const hasNonDuplicate = writeErrors.some((e) => e?.code !== 11000);
      if (err.code === 11000 || (writeErrors.length > 0 && !hasNonDuplicate)) {
        const insertedCount = typeof err.result?.insertedCount === "number" ? err.result.insertedCount : 0;
        return { createdCount: insertedCount };
      }
      // insertMany may throw bulk write error containing duplicates + insertedCount
      if (writeErrors.length > 0 && !hasNonDuplicate) {
        const insertedCount = typeof err.result?.insertedCount === "number" ? err.result.insertedCount : 0;
        return { createdCount: insertedCount };
      }
      throw error;
    }
  },

  async listByRecipient(recipientUserId: string, filters: NotificationListFilters = {}) {
    if (!isValidObjectId(recipientUserId)) return { items: [], total: 0, page: 1, limit: 20, totalPages: 0 };
    const page = Number.isInteger(filters.page) && (filters.page ?? 0) > 0 ? (filters.page as number) : 1;
    const limit = Number.isInteger(filters.limit) && (filters.limit ?? 0) > 0 ? Math.min(filters.limit as number, 50) : 20;
    const skip = (page - 1) * limit;
    const query = { recipientUserId };
    const [items, total] = await Promise.all([
      Notification.find(query).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
      Notification.countDocuments(query),
    ]);
    return { items, total, page, limit, totalPages: total === 0 ? 0 : Math.ceil(total / limit) };
  },

  async countUnread(recipientUserId: string) {
    if (!isValidObjectId(recipientUserId)) return 0;
    return Notification.countDocuments({ recipientUserId, isRead: false });
  },

  async markAsRead(notificationId: string, recipientUserId: string) {
    if (!isValidObjectId(notificationId) || !isValidObjectId(recipientUserId)) return null;
    return Notification.findOneAndUpdate(
      { _id: notificationId, recipientUserId },
      { $set: { isRead: true, readAt: new Date() } },
      { new: true }
    );
  },

  async markAllAsRead(recipientUserId: string) {
    if (!isValidObjectId(recipientUserId)) return { modifiedCount: 0 };
    const result = await Notification.updateMany(
      { recipientUserId, isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );
    return { modifiedCount: result.modifiedCount ?? 0 };
  },

  async findByIdForRecipient(notificationId: string, recipientUserId: string) {
    if (!isValidObjectId(notificationId) || !isValidObjectId(recipientUserId)) return null;
    return Notification.findOne({ _id: notificationId, recipientUserId }).lean();
  },
};
