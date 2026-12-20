import { userRepository } from "../repositories/user.repository.js";
import { recordAdminAudit } from "../../admin-audit/services/admin-audit.service.js";

function createHttpError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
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

  if (String(target._id) === input.actorUserId && input.status === "BLOCKED") {
    throw createHttpError("You cannot block your own admin account.", 400);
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
      before: { status: beforeStatus, role: target.role },
      after: { status: updated.status, role: updated.role },
    },
    requestId: input.requestId ?? null,
  });

  return updated;
}
