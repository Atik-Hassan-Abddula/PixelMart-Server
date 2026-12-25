import {
  createNotifications,
  getAdminRecipientIds,
  type NotificationDraft,
} from "./notification.service.js";
import type {
  NotificationEntityType,
  NotificationRecipientRole,
  NotificationType,
} from "../types/notification.types.js";

type IdLike = string | { toString(): string } | null | undefined;

export interface OrderItemLike {
  sellerId?: IdLike;
  productId?: IdLike;
  productNameSnapshot?: string | null;
}

export interface OrderNotificationContext {
  orderId: string;
  buyerId: string;
  items: OrderItemLike[];
}

function normalizeId(value: IdLike): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  }
  if (value && typeof value === "object" && typeof value.toString === "function") {
    const text = value.toString();
    return text && text !== "[object Object]" ? text : null;
  }
  return null;
}

function truncateText(value: string, maxLength: number): string {
  const trimmed = value.trim();
  return trimmed.length > maxLength ? `${trimmed.slice(0, Math.max(0, maxLength - 1))}…` : trimmed;
}

function withReason(base: string, reason?: string | null): string {
  const trimmed = typeof reason === "string" ? reason.trim() : "";
  if (!trimmed) return base;
  return `${base} Reason: ${truncateText(trimmed, 400)}`;
}

function orderRef(orderId: string): string {
  return `#${orderId.slice(-8).toUpperCase()}`;
}

export function getDistinctSellerIds(items: OrderItemLike[]): string[] {
  const unique = new Set<string>();
  for (const item of items ?? []) {
    const sellerId = normalizeId(item?.sellerId);
    if (sellerId) unique.add(sellerId);
  }
  return [...unique];
}

async function buildAdminDrafts(options: {
  excludeUserIds?: Array<string | null | undefined>;
  eventKey: string;
  type: NotificationType;
  title: string;
  message: string;
  actionUrl: string;
  actorUserId?: string | null;
  entityType: NotificationEntityType;
  entityId?: string | null;
  productId?: string | null;
  productNameSnapshot?: string | null;
}): Promise<NotificationDraft[]> {
  const adminIds = await getAdminRecipientIds(options.excludeUserIds ?? []);
  return adminIds.map((recipientUserId) => ({
    recipientUserId,
    recipientRole: "ADMIN" as const,
    actorUserId: options.actorUserId ?? null,
    productId: options.productId ?? null,
    type: options.type,
    title: options.title,
    message: options.message,
    productNameSnapshot: options.productNameSnapshot ?? null,
    entityType: options.entityType,
    entityId: options.entityId ?? null,
    actionUrl: options.actionUrl,
    eventKey: options.eventKey,
  }));
}

function draft(options: {
  recipientUserId: string;
  recipientRole?: NotificationRecipientRole | null;
  actorUserId?: string | null;
  productId?: string | null;
  type: NotificationType;
  title: string;
  message: string;
  productNameSnapshot?: string | null;
  entityType: NotificationEntityType;
  entityId?: string | null;
  actionUrl: string;
  eventKey: string;
}): NotificationDraft {
  return {
    recipientUserId: options.recipientUserId,
    recipientRole: options.recipientRole ?? null,
    actorUserId: options.actorUserId ?? null,
    productId: options.productId ?? null,
    type: options.type,
    title: options.title,
    message: options.message,
    productNameSnapshot: options.productNameSnapshot ?? null,
    entityType: options.entityType,
    entityId: options.entityId ?? null,
    actionUrl: options.actionUrl,
    eventKey: options.eventKey,
  };
}

// ---------------------------------------------------------------------------
// Orders & payments
// ---------------------------------------------------------------------------

export async function notifyOrderPlaced(context: OrderNotificationContext) {
  const ref = orderRef(context.orderId);
  const drafts: NotificationDraft[] = [
    draft({
      recipientUserId: context.buyerId,
      recipientRole: "BUYER",
      actorUserId: context.buyerId,
      type: "ORDER_PLACED",
      title: "Order placed",
      message: `Your order ${ref} was placed successfully. Complete payment to unlock your downloads.`,
      entityType: "ORDER",
      entityId: context.orderId,
      actionUrl: "/dashboard/buyer?tab=orders",
      eventKey: `order-placed:${context.orderId}`,
    }),
  ];

  for (const sellerId of getDistinctSellerIds(context.items)) {
    drafts.push(
      draft({
        recipientUserId: sellerId,
        recipientRole: "SELLER",
        actorUserId: context.buyerId,
        type: "ORDER_PLACED",
        title: "New order received",
        message: `A new order ${ref} includes your product(s) and is awaiting payment confirmation.`,
        entityType: "ORDER",
        entityId: context.orderId,
        actionUrl: "/dashboard/seller?tab=orders",
        eventKey: `seller-order-placed:${context.orderId}:${sellerId}`,
      })
    );
  }

  drafts.push(
    ...(await buildAdminDrafts({
      excludeUserIds: [context.buyerId],
      eventKey: `admin-order-placed:${context.orderId}`,
      type: "ORDER_PLACED",
      title: "New order placed",
      message: `Order ${ref} was placed and is awaiting payment.`,
      actionUrl: "/dashboard/admin?tab=orders",
      actorUserId: context.buyerId,
      entityType: "ORDER",
      entityId: context.orderId,
    }))
  );

  return createNotifications(drafts);
}

export async function notifyOrderPaid(context: OrderNotificationContext) {
  const ref = orderRef(context.orderId);
  const drafts: NotificationDraft[] = [
    draft({
      recipientUserId: context.buyerId,
      recipientRole: "BUYER",
      actorUserId: context.buyerId,
      type: "ORDER_PAID",
      title: "Payment successful",
      message: `Payment for order ${ref} was confirmed. Your digital downloads are now available.`,
      entityType: "ORDER",
      entityId: context.orderId,
      actionUrl: "/dashboard/buyer?tab=downloads",
      eventKey: `order-paid:${context.orderId}`,
    }),
  ];

  for (const sellerId of getDistinctSellerIds(context.items)) {
    drafts.push(
      draft({
        recipientUserId: sellerId,
        recipientRole: "SELLER",
        actorUserId: context.buyerId,
        type: "ORDER_PAID",
        title: "Payment received for order",
        message: `Payment for order ${ref} was confirmed and your sale is complete.`,
        entityType: "ORDER",
        entityId: context.orderId,
        actionUrl: "/dashboard/seller?tab=orders",
        eventKey: `seller-order-paid:${context.orderId}:${sellerId}`,
      })
    );
  }

  drafts.push(
    ...(await buildAdminDrafts({
      excludeUserIds: [context.buyerId],
      eventKey: `admin-order-paid:${context.orderId}`,
      type: "ORDER_PAID",
      title: "Payment received",
      message: `Payment for order ${ref} was confirmed.`,
      actionUrl: "/dashboard/admin?tab=payments",
      actorUserId: context.buyerId,
      entityType: "ORDER",
      entityId: context.orderId,
    }))
  );

  return createNotifications(drafts);
}

export async function notifyOrderPaymentFailed(
  context: OrderNotificationContext & { status: "FAILED" | "CANCELLED" }
) {
  const ref = orderRef(context.orderId);
  const cancelled = context.status === "CANCELLED";
  const type: NotificationType = cancelled ? "ORDER_CANCELLED" : "ORDER_PAYMENT_FAILED";
  const buyerKey = cancelled ? `order-cancelled:${context.orderId}` : `order-payment-failed:${context.orderId}`;
  const sellerKeyPrefix = cancelled ? "seller-order-cancelled" : "seller-order-payment-failed";
  const adminKey = cancelled ? `admin-order-cancelled:${context.orderId}` : `admin-order-payment-failed:${context.orderId}`;

  const drafts: NotificationDraft[] = [
    draft({
      recipientUserId: context.buyerId,
      recipientRole: "BUYER",
      actorUserId: context.buyerId,
      type,
      title: cancelled ? "Order cancelled" : "Payment failed",
      message: cancelled
        ? `Order ${ref} was cancelled because the checkout session expired or was cancelled.`
        : `Payment for order ${ref} could not be completed. You can return to your cart and try again.`,
      entityType: "ORDER",
      entityId: context.orderId,
      actionUrl: "/dashboard/buyer?tab=orders",
      eventKey: buyerKey,
    }),
  ];

  for (const sellerId of getDistinctSellerIds(context.items)) {
    drafts.push(
      draft({
        recipientUserId: sellerId,
        recipientRole: "SELLER",
        actorUserId: context.buyerId,
        type,
        title: cancelled ? "Order cancelled" : "Payment failed for order",
        message: cancelled
          ? `Order ${ref} was cancelled before payment was completed.`
          : `Payment for order ${ref} was not completed. No sale was recorded.`,
        entityType: "ORDER",
        entityId: context.orderId,
        actionUrl: "/dashboard/seller?tab=orders",
        eventKey: `${sellerKeyPrefix}:${context.orderId}:${sellerId}`,
      })
    );
  }

  drafts.push(
    ...(await buildAdminDrafts({
      excludeUserIds: [context.buyerId],
      eventKey: adminKey,
      type,
      title: cancelled ? "Order cancelled" : "Order payment failed",
      message: cancelled
        ? `Order ${ref} was cancelled after checkout expiry or cancellation.`
        : `Payment for order ${ref} failed.`,
      actionUrl: "/dashboard/admin?tab=orders",
      actorUserId: context.buyerId,
      entityType: "ORDER",
      entityId: context.orderId,
    }))
  );

  return createNotifications(drafts);
}

export async function notifySystemAlert(input: {
  eventId: string;
  eventType?: string | null;
  errorMessage?: string | null;
}) {
  const safeEventId = truncateText(input.eventId, 80);
  const eventTypePart = input.eventType ? ` (${truncateText(input.eventType, 60)})` : "";
  const errorPart = input.errorMessage ? ` ${truncateText(input.errorMessage, 300)}` : "";
  const drafts = await buildAdminDrafts({
    eventKey: `system-alert:webhook:${safeEventId}`,
    type: "SYSTEM_ALERT",
    title: "System alert",
    message: `Stripe webhook ${safeEventId}${eventTypePart} failed processing.${errorPart ? ` ${errorPart}` : ""}`,
    actionUrl: "/dashboard/admin?tab=overview",
    actorUserId: null,
    entityType: "SYSTEM",
    entityId: null,
  });
  return createNotifications(drafts);
}

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

export async function notifyProductSubmitted(input: {
  productId: string;
  productName: string;
  sellerId: string;
  createdAt: Date;
}) {
  const timestamp = input.createdAt.getTime();
  const drafts: NotificationDraft[] = [
    draft({
      recipientUserId: input.sellerId,
      recipientRole: "SELLER",
      actorUserId: input.sellerId,
      productId: input.productId,
      type: "PRODUCT_SUBMITTED",
      title: "Product submitted",
      message: `"${input.productName}" was submitted for admin review.`,
      productNameSnapshot: input.productName,
      entityType: "PRODUCT",
      entityId: input.productId,
      actionUrl: "/dashboard/seller?tab=products",
      eventKey: `product-submitted:${input.productId}:${timestamp}`,
    }),
    ...(await buildAdminDrafts({
      excludeUserIds: [input.sellerId],
      eventKey: `admin-product-submitted:${input.productId}:${timestamp}`,
      type: "PRODUCT_SUBMITTED",
      title: "New product submitted for approval",
      message: `"${input.productName}" was submitted by a seller and is awaiting review.`,
      actionUrl: "/dashboard/admin?tab=products",
      actorUserId: input.sellerId,
      entityType: "PRODUCT",
      entityId: input.productId,
      productId: input.productId,
      productNameSnapshot: input.productName,
    })),
  ];
  return createNotifications(drafts);
}

export async function notifySellerProductUpdated(input: {
  productId: string;
  productName: string;
  sellerId: string;
  updatedAt: Date;
}) {
  const timestamp = input.updatedAt.getTime();
  return createNotifications([
    draft({
      recipientUserId: input.sellerId,
      recipientRole: "SELLER",
      actorUserId: input.sellerId,
      productId: input.productId,
      type: "PRODUCT_UPDATED",
      title: "Product updated",
      message: `"${input.productName}" was updated and submitted for review.`,
      productNameSnapshot: input.productName,
      entityType: "PRODUCT",
      entityId: input.productId,
      actionUrl: "/dashboard/seller?tab=products",
      eventKey: `seller-product-updated:${input.productId}:${timestamp}`,
    }),
  ]);
}

export async function notifyProductApproved(input: {
  productId: string;
  productName: string;
  sellerId: string;
  actorAdminId: string;
  updatedAt: Date;
}) {
  const timestamp = input.updatedAt.getTime();
  const drafts: NotificationDraft[] = [
    draft({
      recipientUserId: input.sellerId,
      recipientRole: "SELLER",
      actorUserId: input.actorAdminId,
      productId: input.productId,
      type: "PRODUCT_APPROVED",
      title: "Product approved",
      message: `"${input.productName}" was approved and is now live on PixelMart.`,
      productNameSnapshot: input.productName,
      entityType: "PRODUCT",
      entityId: input.productId,
      actionUrl: "/dashboard/seller?tab=products",
      eventKey: `product-approved:${input.productId}:${timestamp}`,
    }),
    ...(await buildAdminDrafts({
      excludeUserIds: [input.actorAdminId, input.sellerId],
      eventKey: `admin-product-approved:${input.productId}:${timestamp}`,
      type: "PRODUCT_APPROVED",
      title: "Product approved",
      message: `"${input.productName}" was approved by an administrator.`,
      actionUrl: "/dashboard/admin?tab=products",
      actorUserId: input.actorAdminId,
      entityType: "PRODUCT",
      entityId: input.productId,
      productId: input.productId,
      productNameSnapshot: input.productName,
    })),
  ];
  return createNotifications(drafts);
}

export async function notifyProductRejected(input: {
  productId: string;
  productName: string;
  sellerId: string;
  actorAdminId: string;
  reason: string;
  updatedAt: Date;
}) {
  const timestamp = input.updatedAt.getTime();
  const reason = input.reason.trim();
  const drafts: NotificationDraft[] = [
    draft({
      recipientUserId: input.sellerId,
      recipientRole: "SELLER",
      actorUserId: input.actorAdminId,
      productId: input.productId,
      type: "PRODUCT_REJECTED",
      title: "Product rejected",
      message: withReason(`"${input.productName}" was rejected.`, reason),
      productNameSnapshot: input.productName,
      entityType: "PRODUCT",
      entityId: input.productId,
      actionUrl: "/dashboard/seller?tab=products",
      eventKey: `product-rejected:${input.productId}:${timestamp}`,
    }),
    ...(await buildAdminDrafts({
      excludeUserIds: [input.actorAdminId, input.sellerId],
      eventKey: `admin-product-rejected:${input.productId}:${timestamp}`,
      type: "PRODUCT_REJECTED",
      title: "Product rejected",
      message: withReason(`"${input.productName}" was rejected by an administrator.`, reason),
      actionUrl: "/dashboard/admin?tab=products",
      actorUserId: input.actorAdminId,
      entityType: "PRODUCT",
      entityId: input.productId,
      productId: input.productId,
      productNameSnapshot: input.productName,
    })),
  ];
  return createNotifications(drafts);
}

export async function notifyProductArchived(input: {
  productId: string;
  productName: string;
  sellerId: string;
  actorUserId: string;
  actorRole: "SELLER" | "ADMIN";
  updatedAt: Date;
  affectedBuyerIds?: string[];
}) {
  const timestamp = input.updatedAt.getTime();
  const archivedByAdmin = input.actorRole === "ADMIN";
  const drafts: NotificationDraft[] = [
    draft({
      recipientUserId: input.sellerId,
      recipientRole: "SELLER",
      actorUserId: input.actorUserId,
      productId: input.productId,
      type: "PRODUCT_ARCHIVED",
      title: "Product archived",
      message: archivedByAdmin
        ? `"${input.productName}" was archived by an administrator and is no longer available for purchase.`
        : `"${input.productName}" was archived and is no longer available for purchase.`,
      productNameSnapshot: input.productName,
      entityType: "PRODUCT",
      entityId: input.productId,
      actionUrl: "/dashboard/seller?tab=products",
      eventKey: `product-archived:${input.productId}:${timestamp}`,
    }),
  ];

  const excludedBuyerIds = new Set([input.sellerId, input.actorUserId]);
  for (const buyerId of input.affectedBuyerIds ?? []) {
    if (!buyerId || excludedBuyerIds.has(buyerId)) continue;
    drafts.push(
      draft({
        recipientUserId: buyerId,
        recipientRole: "BUYER",
        actorUserId: input.actorUserId,
        productId: input.productId,
        type: "PRODUCT_UNAVAILABLE",
        title: "Product no longer available",
        message: `"${input.productName}" is no longer available in the store. Your existing purchase and download access remain available.`,
        productNameSnapshot: input.productName,
        entityType: "PRODUCT",
        entityId: input.productId,
        actionUrl: "/dashboard/buyer?tab=downloads",
        eventKey: `product-unavailable:${input.productId}:${timestamp}`,
      })
    );
  }

  if (archivedByAdmin) {
    drafts.push(
      ...(await buildAdminDrafts({
        excludeUserIds: [input.actorUserId, input.sellerId],
        eventKey: `admin-product-archived:${input.productId}:${timestamp}`,
        type: "PRODUCT_ARCHIVED",
        title: "Product archived",
        message: `"${input.productName}" was archived by an administrator.`,
        actionUrl: "/dashboard/admin?tab=products",
        actorUserId: input.actorUserId,
        entityType: "PRODUCT",
        entityId: input.productId,
        productId: input.productId,
        productNameSnapshot: input.productName,
      }))
    );
  }

  return createNotifications(drafts);
}

export async function notifyProductDeleted(input: {
  productId: string;
  productName: string;
  sellerId: string;
  affectedBuyerIds?: string[];
}) {
  const drafts: NotificationDraft[] = [
    draft({
      recipientUserId: input.sellerId,
      recipientRole: "SELLER",
      actorUserId: input.sellerId,
      productId: input.productId,
      type: "PRODUCT_DELETED",
      title: "Product deleted",
      message: `"${input.productName}" was permanently deleted from your store.`,
      productNameSnapshot: input.productName,
      entityType: "PRODUCT",
      entityId: null,
      actionUrl: "/dashboard/seller?tab=products",
      eventKey: `product-deleted:${input.productId}`,
    }),
  ];

  const excludedBuyerIds = new Set([input.sellerId]);
  for (const buyerId of input.affectedBuyerIds ?? []) {
    if (!buyerId || excludedBuyerIds.has(buyerId)) continue;
    drafts.push(
      draft({
        recipientUserId: buyerId,
        recipientRole: "BUYER",
        actorUserId: input.sellerId,
        productId: input.productId,
        type: "PRODUCT_UNAVAILABLE",
        title: "Product no longer available",
        message: `"${input.productName}" was removed from the store by its seller. Your existing purchase remains available in My Downloads.`,
        productNameSnapshot: input.productName,
        entityType: "PRODUCT",
        entityId: null,
        actionUrl: "/dashboard/buyer?tab=downloads",
        eventKey: `product-unavailable:${input.productId}:deleted`,
      })
    );
  }

  return createNotifications(drafts);
}

// ---------------------------------------------------------------------------
// Seller verifications
// ---------------------------------------------------------------------------

export async function notifyVerificationSubmitted(input: {
  verificationId: string;
  sellerId: string;
}) {
  const drafts: NotificationDraft[] = [
    draft({
      recipientUserId: input.sellerId,
      recipientRole: "SELLER",
      actorUserId: input.sellerId,
      type: "VERIFICATION_SUBMITTED",
      title: "Verification submitted",
      message: "Your seller verification request was submitted and is awaiting admin review.",
      entityType: "SELLER_VERIFICATION",
      entityId: input.verificationId,
      actionUrl: "/dashboard/seller?tab=verification",
      eventKey: `verification-submitted:${input.verificationId}`,
    }),
    ...(await buildAdminDrafts({
      excludeUserIds: [input.sellerId],
      eventKey: `admin-verification-submitted:${input.verificationId}`,
      type: "VERIFICATION_SUBMITTED",
      title: "New seller verification submitted",
      message: "A seller submitted a verification request and it is awaiting review.",
      actionUrl: "/dashboard/admin?tab=verifications",
      actorUserId: input.sellerId,
      entityType: "SELLER_VERIFICATION",
      entityId: input.verificationId,
    })),
  ];
  return createNotifications(drafts);
}

export async function notifyVerificationApproved(input: {
  verificationId: string;
  sellerId: string;
  actorAdminId: string;
}) {
  const drafts: NotificationDraft[] = [
    draft({
      recipientUserId: input.sellerId,
      recipientRole: "SELLER",
      actorUserId: input.actorAdminId,
      type: "VERIFICATION_APPROVED",
      title: "Verification approved",
      message: "Your seller verification has been approved.",
      entityType: "SELLER_VERIFICATION",
      entityId: input.verificationId,
      actionUrl: "/dashboard/seller?tab=verification",
      eventKey: `verification-approved:${input.verificationId}`,
    }),
    ...(await buildAdminDrafts({
      excludeUserIds: [input.actorAdminId, input.sellerId],
      eventKey: `admin-verification-approved:${input.verificationId}`,
      type: "VERIFICATION_APPROVED",
      title: "Seller verification approved",
      message: "A seller verification request was approved.",
      actionUrl: "/dashboard/admin?tab=verifications",
      actorUserId: input.actorAdminId,
      entityType: "SELLER_VERIFICATION",
      entityId: input.verificationId,
    })),
  ];
  return createNotifications(drafts);
}

export async function notifyVerificationRejected(input: {
  verificationId: string;
  sellerId: string;
  actorAdminId: string;
  reason: string;
}) {
  const reason = input.reason.trim();
  const drafts: NotificationDraft[] = [
    draft({
      recipientUserId: input.sellerId,
      recipientRole: "SELLER",
      actorUserId: input.actorAdminId,
      type: "VERIFICATION_REJECTED",
      title: "Verification rejected",
      message: withReason("Your seller verification was rejected.", reason),
      entityType: "SELLER_VERIFICATION",
      entityId: input.verificationId,
      actionUrl: "/dashboard/seller?tab=verification",
      eventKey: `verification-rejected:${input.verificationId}`,
    }),
    ...(await buildAdminDrafts({
      excludeUserIds: [input.actorAdminId, input.sellerId],
      eventKey: `admin-verification-rejected:${input.verificationId}`,
      type: "VERIFICATION_REJECTED",
      title: "Seller verification rejected",
      message: withReason("A seller verification request was rejected.", reason),
      actionUrl: "/dashboard/admin?tab=verifications",
      actorUserId: input.actorAdminId,
      entityType: "SELLER_VERIFICATION",
      entityId: input.verificationId,
    })),
  ];
  return createNotifications(drafts);
}

// ---------------------------------------------------------------------------
// Seller applications
// ---------------------------------------------------------------------------

export async function notifySellerApplicationSubmitted(input: {
  applicationId: string;
  applicantId: string;
  storeName: string;
}) {
  const drafts: NotificationDraft[] = [
    draft({
      recipientUserId: input.applicantId,
      recipientRole: "BUYER",
      actorUserId: input.applicantId,
      type: "SELLER_APPLICATION_SUBMITTED",
      title: "Seller application submitted",
      message: `Your application for "${input.storeName}" was submitted and is awaiting review.`,
      entityType: "SELLER_APPLICATION",
      entityId: input.applicationId,
      actionUrl: "/dashboard/buyer?tab=become-seller",
      eventKey: `seller-application-submitted:${input.applicationId}`,
    }),
    ...(await buildAdminDrafts({
      excludeUserIds: [input.applicantId],
      eventKey: `admin-seller-application-submitted:${input.applicationId}`,
      type: "SELLER_APPLICATION_SUBMITTED",
      title: "New seller application",
      message: `A new seller application for "${input.storeName}" is awaiting review.`,
      actionUrl: "/dashboard/admin?tab=sellers",
      actorUserId: input.applicantId,
      entityType: "SELLER_APPLICATION",
      entityId: input.applicationId,
    })),
  ];
  return createNotifications(drafts);
}

export async function notifySellerApplicationApproved(input: {
  applicationId: string;
  applicantId: string;
  storeName: string;
  actorAdminId: string;
}) {
  const drafts: NotificationDraft[] = [
    draft({
      recipientUserId: input.applicantId,
      recipientRole: "SELLER",
      actorUserId: input.actorAdminId,
      type: "SELLER_APPLICATION_APPROVED",
      title: "Seller application approved",
      message: `Your seller application for "${input.storeName}" was approved. Your account now has seller access.`,
      entityType: "SELLER_APPLICATION",
      entityId: input.applicationId,
      actionUrl: "/dashboard/seller",
      eventKey: `seller-application-approved:${input.applicationId}`,
    }),
    ...(await buildAdminDrafts({
      excludeUserIds: [input.actorAdminId, input.applicantId],
      eventKey: `admin-seller-application-approved:${input.applicationId}`,
      type: "SELLER_REGISTERED",
      title: "New seller approved",
      message: `The seller application for "${input.storeName}" was approved and the applicant can now list products.`,
      actionUrl: "/dashboard/admin?tab=sellers",
      actorUserId: input.actorAdminId,
      entityType: "SELLER_APPLICATION",
      entityId: input.applicationId,
    })),
  ];
  return createNotifications(drafts);
}

export async function notifySellerApplicationRejected(input: {
  applicationId: string;
  applicantId: string;
  storeName: string;
  actorAdminId: string;
}) {
  const drafts: NotificationDraft[] = [
    draft({
      recipientUserId: input.applicantId,
      recipientRole: "BUYER",
      actorUserId: input.actorAdminId,
      type: "SELLER_APPLICATION_REJECTED",
      title: "Seller application rejected",
      message: `Your seller application for "${input.storeName}" was not approved.`,
      entityType: "SELLER_APPLICATION",
      entityId: input.applicationId,
      actionUrl: "/dashboard/buyer?tab=become-seller",
      eventKey: `seller-application-rejected:${input.applicationId}`,
    }),
    ...(await buildAdminDrafts({
      excludeUserIds: [input.actorAdminId, input.applicantId],
      eventKey: `admin-seller-application-rejected:${input.applicationId}`,
      type: "SELLER_APPLICATION_REJECTED",
      title: "Seller application rejected",
      message: `The seller application for "${input.storeName}" was rejected.`,
      actionUrl: "/dashboard/admin?tab=sellers",
      actorUserId: input.actorAdminId,
      entityType: "SELLER_APPLICATION",
      entityId: input.applicationId,
    })),
  ];
  return createNotifications(drafts);
}

// ---------------------------------------------------------------------------
// Reviews
// ---------------------------------------------------------------------------

export async function notifyReviewSubmitted(input: {
  reviewId: string;
  productId: string;
  productName: string;
  sellerId: string;
  buyerId: string;
  rating: number;
}) {
  const drafts: NotificationDraft[] = [
    draft({
      recipientUserId: input.buyerId,
      recipientRole: "BUYER",
      actorUserId: input.buyerId,
      productId: input.productId,
      type: "REVIEW_SUBMITTED",
      title: "Review submitted",
      message: `Your review for "${input.productName}" was submitted.`,
      productNameSnapshot: input.productName,
      entityType: "REVIEW",
      entityId: input.reviewId,
      actionUrl: "/dashboard/buyer?tab=reviews",
      eventKey: `review-submitted:${input.reviewId}`,
    }),
  ];

  if (input.sellerId && input.sellerId !== input.buyerId) {
    drafts.push(
      draft({
        recipientUserId: input.sellerId,
        recipientRole: "SELLER",
        actorUserId: input.buyerId,
        productId: input.productId,
        type: "NEW_REVIEW_RECEIVED",
        title: "New review received",
        message: `"${input.productName}" received a new ${input.rating}-star review.`,
        productNameSnapshot: input.productName,
        entityType: "REVIEW",
        entityId: input.reviewId,
        actionUrl: "/dashboard/seller?tab=reviews",
        eventKey: `seller-new-review:${input.reviewId}`,
      })
    );
  }
  return createNotifications(drafts);
}

export async function notifyReviewVisibilityChanged(input: {
  reviewId: string;
  productId: string;
  productName: string;
  sellerId: string | null;
  buyerId: string;
  visibilityStatus: "HIDDEN" | "VISIBLE";
  actorAdminId: string;
  moderationReason?: string | null;
  changedAt: Date;
}) {
  const timestamp = input.changedAt.getTime();
  const hidden = input.visibilityStatus === "HIDDEN";
  const type: NotificationType = hidden ? "REVIEW_HIDDEN" : "REVIEW_RESTORED";
  const buyerKey = hidden ? `review-hidden:${input.reviewId}:${timestamp}` : `review-restored:${input.reviewId}:${timestamp}`;
  const sellerKey = hidden
    ? `seller-review-hidden:${input.reviewId}:${timestamp}`
    : `seller-review-restored:${input.reviewId}:${timestamp}`;
  const reason = typeof input.moderationReason === "string" ? input.moderationReason.trim() : "";

  const drafts: NotificationDraft[] = [
    draft({
      recipientUserId: input.buyerId,
      recipientRole: "BUYER",
      actorUserId: input.actorAdminId,
      productId: input.productId,
      type,
      title: hidden ? "Review hidden" : "Review restored",
      message: hidden
        ? withReason(`Your review for "${input.productName}" was hidden by a moderator.`, reason)
        : `Your review for "${input.productName}" was restored and is visible again.`,
      productNameSnapshot: input.productName,
      entityType: "REVIEW",
      entityId: input.reviewId,
      actionUrl: "/dashboard/buyer?tab=reviews",
      eventKey: buyerKey,
    }),
  ];

  if (input.sellerId && input.sellerId !== input.buyerId) {
    drafts.push(
      draft({
        recipientUserId: input.sellerId,
        recipientRole: "SELLER",
        actorUserId: input.actorAdminId,
        productId: input.productId,
        type,
        title: hidden ? "Review hidden" : "Review restored",
        message: hidden
          ? `A review for "${input.productName}" was hidden by a moderator.`
          : `A review for "${input.productName}" was restored by a moderator.`,
        productNameSnapshot: input.productName,
        entityType: "REVIEW",
        entityId: input.reviewId,
        actionUrl: "/dashboard/seller?tab=reviews",
        eventKey: sellerKey,
      })
    );
  }
  return createNotifications(drafts);
}

export async function notifyReviewRemoved(input: {
  reviewId: string;
  productId: string;
  productName: string;
  sellerId: string | null;
  buyerId: string;
  actorAdminId: string;
  reason: string;
}) {
  const reason = input.reason.trim();
  const drafts: NotificationDraft[] = [
    draft({
      recipientUserId: input.buyerId,
      recipientRole: "BUYER",
      actorUserId: input.actorAdminId,
      productId: input.productId,
      type: "REVIEW_REMOVED",
      title: "Review removed",
      message: withReason(`Your review for "${input.productName}" was removed by a moderator.`, reason),
      productNameSnapshot: input.productName,
      entityType: "REVIEW",
      entityId: input.reviewId,
      actionUrl: "/dashboard/buyer?tab=reviews",
      eventKey: `review-removed:${input.reviewId}`,
    }),
  ];

  if (input.sellerId && input.sellerId !== input.buyerId) {
    drafts.push(
      draft({
        recipientUserId: input.sellerId,
        recipientRole: "SELLER",
        actorUserId: input.actorAdminId,
        productId: input.productId,
        type: "REVIEW_REMOVED",
        title: "Review removed",
        message: `A review for "${input.productName}" was removed by a moderator.`,
        productNameSnapshot: input.productName,
        entityType: "REVIEW",
        entityId: input.reviewId,
        actionUrl: "/dashboard/seller?tab=reviews",
        eventKey: `seller-review-removed:${input.reviewId}`,
      })
    );
  }
  return createNotifications(drafts);
}

// ---------------------------------------------------------------------------
// Accounts, roles & platform activity
// ---------------------------------------------------------------------------

export async function notifyUserRegistered(input: {
  userId: string;
  name?: string | null;
}) {
  if (!/^[a-f0-9]{24}$/i.test(input.userId)) {
    return { createdCount: 0 };
  }
  const displayName = input.name ? truncateText(input.name, 80) : "";
  const drafts = await buildAdminDrafts({
    excludeUserIds: [input.userId],
    eventKey: `user-registered:${input.userId}`,
    type: "USER_REGISTERED",
    title: "New user registered",
    message: displayName
      ? `${displayName} created a new buyer account.`
      : "A new buyer account was registered.",
    actionUrl: "/dashboard/admin?tab=users",
    actorUserId: input.userId,
    entityType: "USER",
    entityId: input.userId,
  });
  return createNotifications(drafts);
}

export async function notifyUserStatusChangedByAdmin(input: {
  actorAdminId: string;
  targetUserId: string;
  targetName?: string | null;
  status: "ACTIVE" | "BLOCKED";
  changedAt: Date;
}) {
  const timestamp = input.changedAt.getTime();
  const blocked = input.status === "BLOCKED";
  const targetName = input.targetName ? truncateText(input.targetName, 80) : "A user";
  const drafts: NotificationDraft[] = [
    draft({
      recipientUserId: input.targetUserId,
      recipientRole: null,
      actorUserId: input.actorAdminId,
      type: "ACCOUNT_STATUS_CHANGED",
      title: blocked ? "Account blocked" : "Account unblocked",
      message: blocked
        ? "Your account has been blocked by an administrator. Please contact support if you believe this is a mistake."
        : "Your account has been unblocked and full access has been restored.",
      entityType: "USER",
      entityId: input.targetUserId,
      actionUrl: "/dashboard/profile",
      eventKey: blocked
        ? `user-blocked:${input.targetUserId}:${timestamp}`
        : `user-unblocked:${input.targetUserId}:${timestamp}`,
    }),
    ...(await buildAdminDrafts({
      excludeUserIds: [input.actorAdminId, input.targetUserId],
      eventKey: blocked
        ? `admin-user-blocked:${input.targetUserId}:${timestamp}`
        : `admin-user-unblocked:${input.targetUserId}:${timestamp}`,
      type: blocked ? "USER_BLOCKED" : "USER_UNBLOCKED",
      title: blocked ? "User blocked" : "User unblocked",
      message: blocked
        ? `${targetName} was blocked by an administrator.`
        : `${targetName} was unblocked by an administrator.`,
      actionUrl: "/dashboard/admin?tab=users",
      actorUserId: input.actorAdminId,
      entityType: "USER",
      entityId: input.targetUserId,
    })),
  ];
  return createNotifications(drafts);
}

export async function notifyUserRoleChangedByAdmin(input: {
  actorAdminId: string;
  targetUserId: string;
  targetName?: string | null;
  previousRole: string;
  newRole: NotificationRecipientRole;
  changedAt: Date;
}) {
  const timestamp = input.changedAt.getTime();
  const targetName = input.targetName ? truncateText(input.targetName, 80) : "A user";
  const targetActionUrl =
    input.newRole === "SELLER"
      ? "/dashboard/seller"
      : input.newRole === "ADMIN"
        ? "/dashboard/admin"
        : "/dashboard/buyer";
  const drafts: NotificationDraft[] = [
    draft({
      recipientUserId: input.targetUserId,
      recipientRole: input.newRole,
      actorUserId: input.actorAdminId,
      type: "USER_ROLE_CHANGED",
      title: "Account role updated",
      message: `Your account role was changed from ${input.previousRole} to ${input.newRole}.`,
      entityType: "USER",
      entityId: input.targetUserId,
      actionUrl: targetActionUrl,
      eventKey: `user-role-changed:${input.targetUserId}:${input.newRole}:${timestamp}`,
    }),
    ...(await buildAdminDrafts({
      excludeUserIds: [input.actorAdminId, input.targetUserId],
      eventKey: `admin-user-role-changed:${input.targetUserId}:${input.newRole}:${timestamp}`,
      type: "USER_ROLE_CHANGED",
      title: "User role changed",
      message: `${targetName} had their role changed from ${input.previousRole} to ${input.newRole}.`,
      actionUrl: "/dashboard/admin?tab=users",
      actorUserId: input.actorAdminId,
      entityType: "USER",
      entityId: input.targetUserId,
    })),
  ];

  if (input.newRole === "SELLER") {
    drafts.push(
      ...(await buildAdminDrafts({
        excludeUserIds: [input.actorAdminId, input.targetUserId],
        eventKey: `admin-new-seller:${input.targetUserId}:${timestamp}`,
        type: "SELLER_REGISTERED",
        title: "New seller",
        message: `${targetName} was granted seller access by an administrator.`,
        actionUrl: "/dashboard/admin?tab=sellers",
        actorUserId: input.actorAdminId,
        entityType: "USER",
        entityId: input.targetUserId,
      }))
    );
  }

  return createNotifications(drafts);
}

// ---------------------------------------------------------------------------
// Refunds
// ---------------------------------------------------------------------------

export async function notifyRefundRequested(
  input: OrderNotificationContext & { refundId: string }
) {
  const ref = orderRef(input.orderId);
  const drafts: NotificationDraft[] = [
    draft({
      recipientUserId: input.buyerId,
      recipientRole: "BUYER",
      actorUserId: input.buyerId,
      type: "REFUND_REQUESTED",
      title: "Refund request submitted",
      message: `Your refund request for order ${ref} was submitted and is awaiting review.`,
      entityType: "REFUND",
      entityId: input.refundId,
      actionUrl: "/dashboard/buyer?tab=orders",
      eventKey: `refund-requested:${input.refundId}`,
    }),
  ];

  for (const sellerId of getDistinctSellerIds(input.items)) {
    drafts.push(
      draft({
        recipientUserId: sellerId,
        recipientRole: "SELLER",
        actorUserId: input.buyerId,
        type: "REFUND_REQUESTED",
        title: "Refund requested for order",
        message: `A buyer requested a refund for order ${ref}, which includes your product(s).`,
        entityType: "REFUND",
        entityId: input.refundId,
        actionUrl: "/dashboard/seller?tab=orders",
        eventKey: `seller-refund-requested:${input.refundId}:${sellerId}`,
      })
    );
  }

  drafts.push(
    ...(await buildAdminDrafts({
      excludeUserIds: [input.buyerId],
      eventKey: `admin-refund-requested:${input.refundId}`,
      type: "REFUND_REQUESTED",
      title: "New refund request",
      message: `A buyer requested a refund for order ${ref}.`,
      actionUrl: "/dashboard/admin?tab=refunds",
      actorUserId: input.buyerId,
      entityType: "REFUND",
      entityId: input.refundId,
    }))
  );

  return createNotifications(drafts);
}

export async function notifyRefundStatusChanged(
  input: OrderNotificationContext & {
    refundId: string;
    status: "APPROVED" | "REJECTED" | "PROCESSED";
    actorAdminId: string;
    rejectionReason?: string | null;
  }
) {
  const ref = orderRef(input.orderId);
  const config = {
    APPROVED: {
      type: "REFUND_APPROVED" as const,
      slug: "refund-approved",
      buyerTitle: "Refund approved",
      buyerMessage: `Your refund request for order ${ref} was approved and is awaiting processing.`,
      sellerTitle: "Refund approved for order",
      sellerMessage: `A refund for order ${ref} was approved.`,
      adminTitle: "Refund approved",
      adminMessage: `Refund request for order ${ref} was approved by an administrator.`,
    },
    REJECTED: {
      type: "REFUND_REJECTED" as const,
      slug: "refund-rejected",
      buyerTitle: "Refund rejected",
      buyerMessage: withReason(
        `Your refund request for order ${ref} was rejected.`,
        input.rejectionReason
      ),
      sellerTitle: "Refund request rejected",
      sellerMessage: `A refund request for order ${ref} was rejected.`,
      adminTitle: "Refund rejected",
      adminMessage: `Refund request for order ${ref} was rejected by an administrator.`,
    },
    PROCESSED: {
      type: "REFUND_PROCESSED" as const,
      slug: "refund-processed",
      buyerTitle: "Refund processed",
      buyerMessage: `Your refund for order ${ref} was processed.`,
      sellerTitle: "Refund processed for order",
      sellerMessage: `A refund for order ${ref} was processed. Your earnings for this order have been reversed.`,
      adminTitle: "Refund processed",
      adminMessage: `Refund request for order ${ref} was processed by an administrator.`,
    },
  }[input.status];

  const drafts: NotificationDraft[] = [
    draft({
      recipientUserId: input.buyerId,
      recipientRole: "BUYER",
      actorUserId: input.actorAdminId,
      type: config.type,
      title: config.buyerTitle,
      message: config.buyerMessage,
      entityType: "REFUND",
      entityId: input.refundId,
      actionUrl: "/dashboard/buyer?tab=orders",
      eventKey: `${config.slug}:${input.refundId}`,
    }),
  ];

  for (const sellerId of getDistinctSellerIds(input.items)) {
    drafts.push(
      draft({
        recipientUserId: sellerId,
        recipientRole: "SELLER",
        actorUserId: input.actorAdminId,
        type: config.type,
        title: config.sellerTitle,
        message: config.sellerMessage,
        entityType: "REFUND",
        entityId: input.refundId,
        actionUrl: "/dashboard/seller?tab=orders",
        eventKey: `seller-${config.slug}:${input.refundId}:${sellerId}`,
      })
    );
  }

  drafts.push(
    ...(await buildAdminDrafts({
      excludeUserIds: [input.actorAdminId, input.buyerId],
      eventKey: `admin-${config.slug}:${input.refundId}`,
      type: config.type,
      title: config.adminTitle,
      message: config.adminMessage,
      actionUrl: "/dashboard/admin?tab=refunds",
      actorUserId: input.actorAdminId,
      entityType: "REFUND",
      entityId: input.refundId,
    }))
  );

  return createNotifications(drafts);
}
