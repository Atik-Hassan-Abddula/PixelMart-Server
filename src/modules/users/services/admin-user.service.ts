import { userRepository } from "../repositories/user.repository.js";
import { recordAdminAudit } from "../../admin-audit/services/admin-audit.service.js";
import { safeNotify } from "../../notifications/services/notification.service.js";
import {
  notifyUserRoleChangedByAdmin,
  notifyUserStatusChangedByAdmin,
} from "../../notifications/services/notification.events.js";
import { isStoredUserRole, normalizeUserRole, type AppUserRole } from "../types/roles.js";

function createHttpError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}

const ASSIGNABLE_USER_ROLES = ["BUYER", "SELLER", "ADMIN"] as const;
type AssignableUserRole = (typeof ASSIGNABLE_USER_ROLES)[number];

export function isAssignableUserRole(value: unknown): value is AssignableUserRole {
  return value === "BUYER" || value === "SELLER" || value === "ADMIN";
}

function getTargetRole(target: { role: unknown }): AppUserRole {
  if (!isStoredUserRole(target.role)) {
    throw createHttpError("User role is invalid.", 400);
  }
  return normalizeUserRole(target.role);
}

export async function updateUserStatusAsAdmin(input: {
  actorUserId: string;
  targetUserId: string;
  status: "ACTIVE" | "BLOCKED";
  requestId?: string | null;
}) {
  const target = await userRepository.findUserById(input.targetUserId);
  if (!target) {
    throw createHttpError("User not found.", 404);
  }

  if (String(target._id) === input.actorUserId) {
    if (input.status === "BLOCKED") {
      throw createHttpError("You cannot block your own admin account.", 400);
    }
    throw createHttpError("You cannot change your own account status.", 400);
  }

  const targetRole = getTargetRole(target);
  if (targetRole === "ADMIN") {
    throw createHttpError("Admin accounts cannot be blocked or unblocked here.", 403);
  }

  const beforeStatus = target.status;
  if (beforeStatus === input.status) {
    // No state mutation; do not create a misleading "successful mutation" audit record.
    return target;
  }

  const updated = await userRepository.updateStatusById(input.targetUserId, input.status);
  if (!updated) {
    throw createHttpError("User not found.", 404);
  }

  await recordAdminAudit({
    actorUserId: input.actorUserId,
    action: "USER_STATUS_CHANGED",
    targetType: "USER",
    targetId: String(updated._id),
    summary: {
      before: { status: beforeStatus },
      after: { status: updated.status },
    },
    requestId: input.requestId ?? null,
  });

  await safeNotify("user status notifications", () =>
    notifyUserStatusChangedByAdmin({
      actorAdminId: input.actorUserId,
      targetUserId: String(updated._id),
      targetName: target.name,
      status: input.status,
      changedAt: new Date(),
    })
  );

  return updated;
}

export async function updateUserRoleAsAdmin(input: {
  actorUserId: string;
  targetUserId: string;
  role: "BUYER" | "SELLER" | "ADMIN";
  requestId?: string | null;
}) {
  const target = await userRepository.findUserById(input.targetUserId);
  if (!target) {
    throw createHttpError("User not found.", 404);
  }

  if (String(target._id) === input.actorUserId) {
    throw createHttpError("You cannot change your own role.", 400);
  }

  const targetRole = getTargetRole(target);
  if (targetRole === "ADMIN") {
    throw createHttpError("Admin account roles cannot be changed.", 403);
  }

  if (!isAssignableUserRole(input.role)) {
    throw createHttpError("Invalid role.", 400);
  }

  if (targetRole === input.role) {
    throw createHttpError("User already has this role.", 400);
  }

  const updated = await userRepository.updateRoleById(input.targetUserId, input.role);
  if (!updated) {
    throw createHttpError("User not found.", 404);
  }

  await recordAdminAudit({
    actorUserId: input.actorUserId,
    action: "USER_ROLE_CHANGED",
    targetType: "USER",
    targetId: String(updated._id),
    summary: {
      before: { role: targetRole },
      after: { role: normalizeUserRole(updated.role) },
    },
    requestId: input.requestId ?? null,
  });

  await safeNotify("user role notifications", () =>
    notifyUserRoleChangedByAdmin({
      actorAdminId: input.actorUserId,
      targetUserId: String(updated._id),
      targetName: target.name,
      previousRole: targetRole,
      newRole: input.role,
      changedAt: new Date(),
    })
  );

  return updated;
}
