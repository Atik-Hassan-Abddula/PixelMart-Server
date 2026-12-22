import { notificationRepository } from "../repositories/notification.repository.js";
import { orderRepository } from "../../orders/repositories/order.repository.js";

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
  type: "PRODUCT_UPDATED";
  title: string;
  message: string;
  productId: string;
  productName: string;
  isRead: boolean;
  readAt: Date | null;
  createdAt: Date | null;
}

function toDto(n: any): NotificationDto {
  return {
    id: String(n._id),
    type: n.type,
    title: n.title,
    message: n.message,
    productId: String(n.productId),
    productName: n.productNameSnapshot,
    isRead: Boolean(n.isRead),
    readAt: n.readAt ?? null,
    createdAt: n.createdAt ?? null,
  };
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
      actorUserId: input.actorUserId,
      productId: input.productId,
      type: "PRODUCT_UPDATED" as const,
      title,
      message,
      productNameSnapshot: input.productName,
      eventKey,
    }))
  );

  return { createdCount: result.createdCount, recipientCount: recipientIds.length, eventKey };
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
