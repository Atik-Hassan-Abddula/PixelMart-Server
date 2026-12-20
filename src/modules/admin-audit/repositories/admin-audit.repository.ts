import { AdminAuditLog } from "../models/admin-audit.model.js";
import type { AdminAuditRecordInput } from "../types/admin-audit.types.js";

export const adminAuditRepository = {
  // Append-only create. No update/delete repository methods are exposed.
  async create(input: AdminAuditRecordInput) {
    return AdminAuditLog.create({
      actorUserId: input.actorUserId,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      summary: input.summary ?? null,
      reason: input.reason ?? null,
      requestId: input.requestId ?? null,
    });
  },
};
