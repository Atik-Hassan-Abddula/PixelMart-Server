import test from "node:test";
import assert from "node:assert/strict";
import { notificationRepository } from "../repositories/notification.repository.js";
import { orderRepository } from "../../orders/repositories/order.repository.js";
import {
  buildProductUpdateEventKey,
  getMyUnreadNotificationCount,
  getProductUpdateRecipients,
  listMyNotifications,
  markAllMyNotificationsAsRead,
  markMyNotificationAsRead,
  notifyProductUpdated,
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
