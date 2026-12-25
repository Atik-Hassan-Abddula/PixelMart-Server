import mongoose from "mongoose";
import { notificationRepository, type NotificationCreateInput } from "../repositories/notification.repository.js";
import { orderRepository } from "../../orders/repositories/order.repository.js";
import { userRepository } from "../../users/repositories/user.repository.js";
import type {
  NotificationEntityType,
  NotificationRecipientRole,
  NotificationType,
} from "../types/notification.types.js";

function createHttpError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}

export interface ProductUpdatedNotificationInput {
  productId: string;
  productName: string;
  actorUserId: string; // seller who updated
  updatedAt: Date;
}

export interface NotificationDto {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  productId: string | null;
  productName: string | null;
  entityType: NotificationEntityType | null;
  entityId: string | null;
  actionUrl: string | null;
  isRead: boolean;
  readAt: Date | null;
  createdAt: Date | null;
}

export type NotificationDraft = {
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
};

function toDto(n: any): NotificationDto {
  return {
    id: String(n._id),
    type: n.type,
    title: n.title,
    message: n.message,
    productId: n.productId ? String(n.productId) : null,
    productName: n.productNameSnapshot ?? null,
    entityType: n.entityType ?? null,
    entityId: n.entityId ? String(n.entityId) : null,
    actionUrl: n.actionUrl ?? null,
    isRead: Boolean(n.isRead),
    readAt: n.readAt ?? null,
    createdAt: n.createdAt ?? null,
  };
}

function sanitizeActionUrl(actionUrl: string | null | undefined): string | null {
  if (typeof actionUrl !== "string") return null;
  const trimmed = actionUrl.trim();
  if (!trimmed || trimmed.length > 500) return null;
  // Only relative in-app destinations are allowed. This prevents open redirects or
  // protocol-relative URLs from ever being stored in notification records.
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  return trimmed;
}

export function buildProductUpdateEventKey(productId: string, updatedAt: Date): string {
  return `product-updated:${productId}:${updatedAt.getTime()}`;
}

export async function getProductUpdateRecipients(productId: string, actorUserId: string): Promise<string[]> {
  // Recipients from existing Order data: distinct buyers who PAID for this product.
  // Wishlist is frontend-localStorage only in this codebase (no server wishlist model/data),
  // so backend cannot safely derive wishlist recipients.
  const buyerIds = await orderRepository.findDistinctBuyerIdsByPaidProduct(productId);
  const unique = new Set<string>();
  for (const id of buyerIds) {
    if (!id) continue;
    if (String(id) === String(actorUserId)) continue; // never notify the seller actor
    unique.add(String(id));
  }
  return [...unique];
}

export async function notifyProductUpdated(input: ProductUpdatedNotificationInput): Promise<{ createdCount: number; recipientCount: number; eventKey: string }> {
  const eventKey = buildProductUpdateEventKey(input.productId, input.updatedAt);
  const recipientIds = await getProductUpdateRecipients(input.productId, input.actorUserId);

  if (recipientIds.length === 0) {
    return { createdCount: 0, recipientCount: 0, eventKey };
  }

  const title = "Product updated";
  const message = `${input.productName} was updated by the seller. Check the product details for the latest version.`;
  const result = await notificationRepository.createManyIgnoreDuplicates(
    recipientIds.map((recipientUserId) => ({
      recipientUserId,
      recipientRole: "BUYER" as const,
      actorUserId: input.actorUserId,
      productId: input.productId,
      type: "PRODUCT_UPDATED" as const,
      title,
      message,
      productNameSnapshot: input.productName,
      entityType: "PRODUCT" as const,
      entityId: input.productId,
      actionUrl: `/products/${input.productId}`,
      eventKey,
    }))
  );

  return { createdCount: result.createdCount, recipientCount: recipientIds.length, eventKey };
}

/**
 * Generic entry point for all other notification events. Invalid recipients are filtered
 * by the repository; duplicate drafts for the same recipient + product + event key are
 * collapsed before persistence.
 */
export async function createNotifications(items: NotificationDraft[]): Promise<{ createdCount: number }> {
  if (items.length === 0) return { createdCount: 0 };

  const seenKeys = new Set<string>();
  const normalized: NotificationCreateInput[] = [];
  for (const item of items) {
    if (!item.recipientUserId || !mongoose.isValidObjectId(item.recipientUserId)) continue;
    const productId = item.productId && mongoose.isValidObjectId(item.productId) ? item.productId : null;
    const dedupeKey = `${item.recipientUserId}:${productId ?? "null"}:${item.eventKey}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);
    normalized.push({
      recipientUserId: item.recipientUserId,
      recipientRole: item.recipientRole ?? null,
      actorUserId: item.actorUserId ?? null,
      productId,
      type: item.type,
      title: item.title,
      message: item.message,
      productNameSnapshot: item.productNameSnapshot ?? null,
      entityType: item.entityType ?? "SYSTEM",
      entityId: item.entityId ?? null,
      actionUrl: sanitizeActionUrl(item.actionUrl),
      eventKey: item.eventKey,
    });
  }

  if (normalized.length === 0) return { createdCount: 0 };
  return notificationRepository.createManyIgnoreDuplicates(normalized);
}

/**
 * Notification emission is always best-effort: business mutations must never fail or roll
 * back because a notification could not be written.
 */
export async function safeNotify<T>(label: string, task: () => Promise<T>): Promise<T | null> {
  try {
    return await task();
  } catch (error) {
    console.error(`[notifications] ${label} failed:`, error);
    return null;
  }
}

export async function getAdminRecipientIds(
  excludeUserIds: Array<string | null | undefined> = []
): Promise<string[]> {
  const excluded = [
    ...new Set(
      excludeUserIds.filter(
        (id): id is string => typeof id === "string" && mongoose.isValidObjectId(id)
      )
    ),
  ];
  const ids = await userRepository.findAdminIds(excluded);
  const excludedSet = new Set(excluded);
  return [...new Set(ids.map((id) => String(id)))].filter((id) => !excludedSet.has(id));
}

export async function listMyNotifications(recipientUserId: string, filters: { page?: number; limit?: number }) {
  const result = await notificationRepository.listByRecipient(recipientUserId, filters);
  return {
    ...result,
    items: result.items.map(toDto),
  };
}

export async function getMyUnreadNotificationCount(recipientUserId: string) {
  const count = await notificationRepository.countUnread(recipientUserId);
  return { unreadCount: count };
}

export async function markMyNotificationAsRead(notificationId: string, recipientUserId: string) {
  const updated = await notificationRepository.markAsRead(notificationId, recipientUserId);
  if (!updated) {
    // Either missing or not owned by recipient
    const exists = await notificationRepository.findByIdForRecipient(notificationId, recipientUserId);
    if (!exists) throw createHttpError("Notification not found.", 404);
    return toDto(exists);
  }
  return toDto(updated);
}

export async function markAllMyNotificationsAsRead(recipientUserId: string) {
  return notificationRepository.markAllAsRead(recipientUserId);
}

export async function deleteMyNotification(notificationId: string, recipientUserId: string) {
  const deleted = await notificationRepository.deleteByIdForRecipient(notificationId, recipientUserId);
  if (!deleted) {
    // Missing and not-owned both return 404 to avoid leaking other users' notification IDs.
    throw createHttpError("Notification not found.", 404);
  }
  return { id: notificationId, deleted: true };
}
