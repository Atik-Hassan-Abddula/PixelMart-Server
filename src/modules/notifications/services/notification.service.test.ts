import test from "node:test";
import assert from "node:assert/strict";
import { notificationRepository } from "../repositories/notification.repository.js";
import { orderRepository } from "../../orders/repositories/order.repository.js";
import {
  buildProductUpdateEventKey,
  createNotifications,
  deleteMyNotification,
  getMyUnreadNotificationCount,
  getProductUpdateRecipients,
  listMyNotifications,
  markAllMyNotificationsAsRead,
  markMyNotificationAsRead,
  notifyProductUpdated,
  safeNotify,
} from "./notification.service.js";

const actorSellerId = "507f1f77bcf86cd799439011";
const buyerA = "507f1f77bcf86cd799439012";
const buyerB = "507f1f77bcf86cd799439013";
const productId = "507f1f77bcf86cd799439021";

test("getProductUpdateRecipients returns distinct paid buyers excluding seller actor", async () => {
  const orig = orderRepository.findDistinctBuyerIdsByPaidProduct;
  try {
    orderRepository.findDistinctBuyerIdsByPaidProduct = (async () => [buyerA, buyerB, buyerA, actorSellerId]) as any;
    const recipients = await getProductUpdateRecipients(productId, actorSellerId);
    assert.deepEqual(recipients.sort(), [buyerA, buyerB].sort());
  } finally {
    orderRepository.findDistinctBuyerIdsByPaidProduct = orig;
  }
});

test("notifyProductUpdated creates notifications for recipients and uses stable event key", async () => {
  const origBuyers = orderRepository.findDistinctBuyerIdsByPaidProduct;
  const origCreate = notificationRepository.createManyIgnoreDuplicates;
  const captured: any[] = [];
  try {
    orderRepository.findDistinctBuyerIdsByPaidProduct = (async () => [buyerA, buyerB]) as any;
    notificationRepository.createManyIgnoreDuplicates = (async (items: any[]) => { captured.push(...items); return { createdCount: items.length }; }) as any;

    const updatedAt = new Date("2026-01-01T00:00:00.000Z");
    const result = await notifyProductUpdated({ productId, productName: "UI Kit", actorUserId: actorSellerId, updatedAt });
    assert.equal(result.recipientCount, 2);
    assert.equal(result.createdCount, 2);
    assert.equal(result.eventKey, buildProductUpdateEventKey(productId, updatedAt));
    assert.equal(captured.length, 2);
    assert.ok(captured.every((n) => n.type === "PRODUCT_UPDATED"));
    assert.ok(captured.every((n) => n.eventKey === result.eventKey));
    assert.ok(captured.every((n) => n.actorUserId === actorSellerId));
    assert.ok(captured.every((n) => n.productId === productId));
  } finally {
    orderRepository.findDistinctBuyerIdsByPaidProduct = origBuyers;
    notificationRepository.createManyIgnoreDuplicates = origCreate;
  }
});

test("notifyProductUpdated returns zero when there are no eligible recipients", async () => {
  const origBuyers = orderRepository.findDistinctBuyerIdsByPaidProduct;
  const origCreate = notificationRepository.createManyIgnoreDuplicates;
  let called = false;
  try {
    orderRepository.findDistinctBuyerIdsByPaidProduct = (async () => []) as any;
    notificationRepository.createManyIgnoreDuplicates = (async () => { called = true; return { createdCount: 0 }; }) as any;
    const result = await notifyProductUpdated({ productId, productName: "UI Kit", actorUserId: actorSellerId, updatedAt: new Date() });
    assert.equal(result.recipientCount, 0);
    assert.equal(result.createdCount, 0);
    assert.equal(called, false);
  } finally {
    orderRepository.findDistinctBuyerIdsByPaidProduct = origBuyers;
    notificationRepository.createManyIgnoreDuplicates = origCreate;
  }
});

test("listMyNotifications maps notifications for the recipient", async () => {
  const orig = notificationRepository.listByRecipient;
  try {
    notificationRepository.listByRecipient = (async () => ({
      items: [{ _id: "n1", type: "PRODUCT_UPDATED", title: "Product updated", message: "m", productId, productNameSnapshot: "UI Kit", isRead: false, readAt: null, createdAt: new Date("2026-01-01T00:00:00.000Z") }],
      total: 1, page: 1, limit: 20, totalPages: 1,
    })) as any;
    const result = await listMyNotifications(buyerA, { page: 1, limit: 20 });
    assert.equal(result.items[0]?.id, "n1");
    assert.equal(result.items[0]?.productName, "UI Kit");
    assert.equal(result.items[0]?.isRead, false);
  } finally {
    notificationRepository.listByRecipient = orig;
  }
});

test("getMyUnreadNotificationCount returns unread count", async () => {
  const orig = notificationRepository.countUnread;
  try {
    notificationRepository.countUnread = (async () => 3) as any;
    const result = await getMyUnreadNotificationCount(buyerA);
    assert.deepEqual(result, { unreadCount: 3 });
  } finally {
    notificationRepository.countUnread = orig;
  }
});

test("markMyNotificationAsRead returns 404 when notification is missing/not owned", async () => {
  const origMark = notificationRepository.markAsRead;
  const origFind = notificationRepository.findByIdForRecipient;
  try {
    notificationRepository.markAsRead = (async () => null) as any;
    notificationRepository.findByIdForRecipient = (async () => null) as any;
    await assert.rejects(() => markMyNotificationAsRead("507f1f77bcf86cd799439099", buyerA), (err: any) => err?.statusCode === 404);
  } finally {
    notificationRepository.markAsRead = origMark;
    notificationRepository.findByIdForRecipient = origFind;
  }
});

test("markAllMyNotificationsAsRead returns modified count", async () => {
  const orig = notificationRepository.markAllAsRead;
  try {
    notificationRepository.markAllAsRead = (async () => ({ modifiedCount: 5 })) as any;
    const result = await markAllMyNotificationsAsRead(buyerA);
    assert.deepEqual(result, { modifiedCount: 5 });
  } finally {
    notificationRepository.markAllAsRead = orig;
  }
});


test("notifyProductUpdated uses a different event key for a later update of the same product (allows new notification)", async () => {
  const origBuyers = orderRepository.findDistinctBuyerIdsByPaidProduct;
  const origCreate = notificationRepository.createManyIgnoreDuplicates;
  const keys: string[] = [];
  try {
    orderRepository.findDistinctBuyerIdsByPaidProduct = (async () => [buyerA]) as any;
    notificationRepository.createManyIgnoreDuplicates = (async (items: any[]) => { keys.push(items[0].eventKey); return { createdCount: items.length }; }) as any;

    const first = await notifyProductUpdated({ productId, productName: "UI Kit", actorUserId: actorSellerId, updatedAt: new Date("2026-01-01T00:00:00.000Z") });
    const second = await notifyProductUpdated({ productId, productName: "UI Kit v2", actorUserId: actorSellerId, updatedAt: new Date("2026-01-02T00:00:00.000Z") });

    assert.notEqual(first.eventKey, second.eventKey);
    assert.equal(keys.length, 2);
    assert.notEqual(keys[0], keys[1]);
  } finally {
    orderRepository.findDistinctBuyerIdsByPaidProduct = origBuyers;
    notificationRepository.createManyIgnoreDuplicates = origCreate;
  }
});

test("markMyNotificationAsRead marks only the targeted notification (repo scoped by id+recipient)", async () => {
  const origMark = notificationRepository.markAsRead;
  const calls: any[] = [];
  try {
    notificationRepository.markAsRead = (async (notificationId: string, recipientUserId: string) => {
      calls.push({ notificationId, recipientUserId });
      return { _id: notificationId, type: "PRODUCT_UPDATED", title: "t", message: "m", productId, productNameSnapshot: "UI Kit", isRead: true, readAt: new Date(), createdAt: new Date() };
    }) as any;
    const result = await markMyNotificationAsRead("507f1f77bcf86cd799439099", buyerA);
    assert.equal(result.isRead, true);
    assert.deepEqual(calls, [{ notificationId: "507f1f77bcf86cd799439099", recipientUserId: buyerA }]);
  } finally {
    notificationRepository.markAsRead = origMark;
  }
});

test("listMyNotifications maps entity metadata and actionUrl and keeps legacy product fields", async () => {
  const orig = notificationRepository.listByRecipient;
  try {
    notificationRepository.listByRecipient = (async () => ({
      items: [
        {
          _id: { toString: () => "n2" },
          type: "ORDER_PAID",
          title: "Payment successful",
          message: "Paid",
          productId: null,
          productNameSnapshot: null,
          entityType: "ORDER",
          entityId: { toString: () => "order-1" },
          actionUrl: "/dashboard/buyer?tab=downloads",
          isRead: true,
          readAt: new Date("2026-01-02T00:00:00.000Z"),
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
        },
      ],
      total: 1,
      page: 1,
      limit: 20,
      totalPages: 1,
    })) as any;
    const result = await listMyNotifications(buyerA, { page: 1, limit: 20 });
    assert.equal(result.items[0]?.productId, null);
    assert.equal(result.items[0]?.productName, null);
    assert.equal(result.items[0]?.entityType, "ORDER");
    assert.equal(result.items[0]?.entityId, "order-1");
    assert.equal(result.items[0]?.actionUrl, "/dashboard/buyer?tab=downloads");
    assert.equal(result.items[0]?.isRead, true);
  } finally {
    notificationRepository.listByRecipient = orig;
  }
});

test("deleteMyNotification deletes only when owned by the recipient", async () => {
  const origDelete = notificationRepository.deleteByIdForRecipient;
  const calls: any[] = [];
  try {
    notificationRepository.deleteByIdForRecipient = (async (notificationId: string, recipientUserId: string) => {
      calls.push({ notificationId, recipientUserId });
      return notificationId === "507f1f77bcf86cd799439099" && recipientUserId === buyerA ? { _id: notificationId } : null;
    }) as any;

    const result = await deleteMyNotification("507f1f77bcf86cd799439099", buyerA);
    assert.deepEqual(result, { id: "507f1f77bcf86cd799439099", deleted: true });

    // Another user's attempt is scoped to their own recipient id and returns 404.
    await assert.rejects(
      () => deleteMyNotification("507f1f77bcf86cd799439099", buyerB),
      (err: any) => err?.statusCode === 404
    );
    await assert.rejects(
      () => deleteMyNotification("507f1f77bcf86cd799439098", buyerA),
      (err: any) => err?.statusCode === 404
    );
    assert.deepEqual(calls, [
      { notificationId: "507f1f77bcf86cd799439099", recipientUserId: buyerA },
      { notificationId: "507f1f77bcf86cd799439099", recipientUserId: buyerB },
      { notificationId: "507f1f77bcf86cd799439098", recipientUserId: buyerA },
    ]);
  } finally {
    notificationRepository.deleteByIdForRecipient = origDelete;
  }
});

test("createNotifications filters invalid recipients, deduplicates drafts and sanitizes action URLs", async () => {
  const origCreate = notificationRepository.createManyIgnoreDuplicates;
  let captured: any[] = [];
  try {
    notificationRepository.createManyIgnoreDuplicates = (async (items: any[]) => {
      captured = items;
      return { createdCount: items.length };
    }) as any;

    const result = await createNotifications([
      {
        recipientUserId: buyerA,
        recipientRole: "BUYER",
        actorUserId: null,
        type: "ORDER_PLACED",
        title: "Order placed",
        message: "Placed",
        entityType: "ORDER",
        entityId: "507f1f77bcf86cd799439098",
        actionUrl: "/dashboard/buyer?tab=orders",
        eventKey: "order-placed:1",
      },
      {
        // exact duplicate should collapse
        recipientUserId: buyerA,
        recipientRole: "BUYER",
        type: "ORDER_PLACED",
        title: "Order placed duplicate",
        message: "Placed",
        entityType: "ORDER",
        entityId: "507f1f77bcf86cd799439098",
        actionUrl: "https://evil.example/phish",
        eventKey: "order-placed:1",
      },
      {
        // invalid recipient should be dropped
        recipientUserId: "not-an-id",
        type: "ORDER_PLACED",
        title: "Bad",
        message: "Bad",
        eventKey: "bad:1",
      },
      {
        recipientUserId: buyerB,
        type: "SYSTEM_ALERT",
        title: "Alert",
        message: "Unsafe URL",
        actionUrl: "//evil.example",
        eventKey: "alert:1",
      },
    ]);

    assert.equal(result.createdCount, 2);
    assert.equal(captured.length, 2);
    assert.equal(captured[0]?.recipientUserId, buyerA);
    assert.equal(captured[0]?.actionUrl, "/dashboard/buyer?tab=orders");
    assert.equal(captured[0]?.productId, null);
    assert.equal(captured[1]?.recipientUserId, buyerB);
    assert.equal(captured[1]?.actionUrl, null);
    assert.equal(captured[1]?.entityType, "SYSTEM");
  } finally {
    notificationRepository.createManyIgnoreDuplicates = origCreate;
  }
});

test("notifyProductUpdated stores product navigation metadata and buyer role", async () => {
  const origBuyers = orderRepository.findDistinctBuyerIdsByPaidProduct;
  const origCreate = notificationRepository.createManyIgnoreDuplicates;
  const captured: any[] = [];
  try {
    orderRepository.findDistinctBuyerIdsByPaidProduct = (async () => [buyerA]) as any;
    notificationRepository.createManyIgnoreDuplicates = (async (items: any[]) => { captured.push(...items); return { createdCount: items.length }; }) as any;
    await notifyProductUpdated({ productId, productName: "UI Kit", actorUserId: actorSellerId, updatedAt: new Date("2026-01-01T00:00:00.000Z") });
    assert.equal(captured[0]?.recipientRole, "BUYER");
    assert.equal(captured[0]?.entityType, "PRODUCT");
    assert.equal(captured[0]?.entityId, productId);
    assert.equal(captured[0]?.actionUrl, `/products/${productId}`);
  } finally {
    orderRepository.findDistinctBuyerIdsByPaidProduct = origBuyers;
    notificationRepository.createManyIgnoreDuplicates = origCreate;
  }
});

test("safeNotify returns null and does not throw when notification work fails", async () => {
  const origError = console.error;
  let logged = 0;
  try {
    console.error = (() => { logged += 1; }) as any;
    const result = await safeNotify("test notification", async () => {
      throw new Error("notification storage offline");
    });
    assert.equal(result, null);
    assert.equal(logged, 1);
  } finally {
    console.error = origError;
  }
});
