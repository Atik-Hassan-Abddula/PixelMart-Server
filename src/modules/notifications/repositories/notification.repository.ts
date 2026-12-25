import mongoose from "mongoose";
import { Notification } from "../models/notification.model.js";
import type {
  NotificationEntityType,
  NotificationListFilters,
  NotificationRecipientRole,
  NotificationType,
} from "../types/notification.types.js";

function isValidObjectId(id: string | null | undefined): id is string {
  return typeof id === "string" && mongoose.isValidObjectId(id);
}

export interface NotificationCreateInput {
  recipientUserId: string;
  recipientRole?: NotificationRecipientRole | null;
  actorUserId?: string | null;
  productId?: string | null;
  type: NotificationType;
  title: string;
  message: string;
  productNameSnapshot?: string | null;
  entityType?: NotificationEntityType | null;
  entityId?: string | null;
  actionUrl?: string | null;
  eventKey: string;
}

function truncate(value: string, maxLength: number): string {
  return value.length > maxLength ? value.slice(0, maxLength) : value;
}

export const notificationRepository = {
  async createManyIgnoreDuplicates(items: NotificationCreateInput[]) {
    if (items.length === 0) return { createdCount: 0 };

    const seenKeys = new Set<string>();
    const docs = [];
    for (const item of items) {
      // Only the recipient is mandatory. Actor, product and related entities are optional
      // because notifications now cover orders, refunds, reviews, accounts and platform events.
      if (!isValidObjectId(item.recipientUserId)) continue;

      const productId = isValidObjectId(item.productId) ? item.productId : null;
      const dedupeKey = `${item.recipientUserId}:${productId ?? "null"}:${item.eventKey}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      docs.push({
        recipientUserId: item.recipientUserId,
        recipientRole: item.recipientRole ?? null,
        actorUserId: isValidObjectId(item.actorUserId) ? item.actorUserId : null,
        productId,
        type: item.type,
        title: truncate(item.title.trim(), 200),
        message: truncate(item.message.trim(), 1000),
        productNameSnapshot: item.productNameSnapshot
          ? truncate(item.productNameSnapshot.trim(), 200)
          : null,
        entityType: item.entityType ?? "SYSTEM",
        entityId: isValidObjectId(item.entityId) ? item.entityId : null,
        actionUrl: item.actionUrl ? truncate(item.actionUrl.trim(), 500) : null,
        eventKey: truncate(item.eventKey.trim(), 120),
        isRead: false,
        readAt: null,
      });
    }

    if (docs.length === 0) return { createdCount: 0 };

    try {
      const result = await Notification.insertMany(docs, { ordered: false });
      return { createdCount: result.length };
    } catch (error) {
      // Duplicate key errors are expected when the same business event is processed again.
      const err = error as {
        writeErrors?: Array<{ code?: number }>;
        code?: number;
        insertedCount?: number;
        result?: { insertedCount?: number; nInserted?: number };
      };
      const writeErrors = Array.isArray(err.writeErrors) ? err.writeErrors : [];
      const hasNonDuplicate = writeErrors.some((e) => e?.code !== 11000);
      if (hasNonDuplicate) {
        throw error;
      }
      if (err.code === 11000 || writeErrors.length > 0) {
        const insertedCount =
          typeof err.insertedCount === "number"
            ? err.insertedCount
            : typeof err.result?.insertedCount === "number"
              ? err.result.insertedCount
              : typeof err.result?.nInserted === "number"
                ? err.result.nInserted
                : 0;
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
    // $setOnInsert is not needed; readAt is set only if it was previously unread so the
    // original read timestamp is preserved on repeated requests.
    const existing = await Notification.findOne({ _id: notificationId, recipientUserId });
    if (!existing) return null;
    if (existing.isRead) return existing;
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

  async deleteByIdForRecipient(notificationId: string, recipientUserId: string) {
    if (!isValidObjectId(notificationId) || !isValidObjectId(recipientUserId)) return null;
    return Notification.findOneAndDelete({ _id: notificationId, recipientUserId });
  },
};
