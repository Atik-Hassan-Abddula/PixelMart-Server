import test from "node:test";
import assert from "node:assert/strict";
import { buildAdminAuditRecord, recordAdminAudit, sanitizeAuditValue } from "./admin-audit.service.js";

test("buildAdminAuditRecord keeps safe summary fields and excludes sensitive keys", () => {
  const record = buildAdminAuditRecord({
    actorUserId: "admin-1",
    action: "PRODUCT_REJECTED",
    targetType: "PRODUCT",
    targetId: "product-1",
    summary: {
      before: { status: "PENDING", digitalFileId: "secret-file-id", thumbnailFileId: "thumb-id" },
      after: { status: "REJECTED", password: "nope", token: "nope" },
    },
    reason: "Policy violation",
    requestId: "req-123",
  });

  assert.equal(record.actorUserId, "admin-1");
  assert.deepEqual(record.summary, {
    before: { status: "PENDING" },
    after: { status: "REJECTED" },
  });
  assert.equal(record.reason, "Policy violation");
  assert.equal(record.requestId, "req-123");
});

test("sanitizeAuditValue strips nested sensitive keys and raw-body-like fields", () => {
  const sanitized = sanitizeAuditValue({
    status: "ACTIVE",
    stripePaymentIntentId: "pi_123",
    nested: { cookie: "abc", safe: true },
    requestBody: { password: "x" },
  }) as Record<string, unknown>;

  assert.deepEqual(sanitized, { status: "ACTIVE", nested: { safe: true } });
});

test("recordAdminAudit persists sanitized record with actor attribution", async () => {
  let captured: unknown = null;
  await recordAdminAudit(
    {
      actorUserId: "admin-99",
      action: "USER_STATUS_CHANGED",
      targetType: "USER",
      targetId: "user-1",
      summary: { before: { status: "ACTIVE" }, after: { status: "BLOCKED" } },
      requestId: "req-1",
    },
    {
      create: async (record) => {
        captured = record;
        return { _id: "audit-1" };
      },
    }
  );

  assert.deepEqual(captured, {
    actorUserId: "admin-99",
    action: "USER_STATUS_CHANGED",
    targetType: "USER",
    targetId: "user-1",
    summary: { before: { status: "ACTIVE" }, after: { status: "BLOCKED" } },
    reason: null,
    requestId: "req-1",
  });
});

test("recordAdminAudit throws when persistence fails (does not silently succeed)", async () => {
  await assert.rejects(
    () =>
      recordAdminAudit(
        {
          actorUserId: "admin-99",
          action: "CATEGORY_CREATED",
          targetType: "CATEGORY",
          targetId: "cat-1",
          summary: { before: null, after: { name: "Icons", slug: "icons", isActive: true } },
        },
        {
          create: async () => {
            throw new Error("db unavailable");
          },
        }
      ),
    (error: any) => {
      assert.equal(error.statusCode, 500);
      assert.match(error.message, /audit logging failed/i);
      return true;
    }
  );
});

test("buildAdminAuditRecord rejects missing actor or invalid action/target", () => {
  assert.throws(() => buildAdminAuditRecord({
    actorUserId: "",
    action: "USER_STATUS_CHANGED",
    targetType: "USER",
    targetId: "u1",
  }));

  assert.throws(() => buildAdminAuditRecord({
    actorUserId: "a1",
    action: "NOPE" as any,
    targetType: "USER",
    targetId: "u1",
  }));
});
