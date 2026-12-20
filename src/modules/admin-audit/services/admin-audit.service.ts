import { adminAuditRepository } from "../repositories/admin-audit.repository.js";
import {
  ADMIN_AUDIT_ACTIONS,
  ADMIN_AUDIT_TARGET_TYPES,
  type AdminAuditAction,
  type AdminAuditRecordInput,
  type AdminAuditTargetType,
} from "../types/admin-audit.types.js";

const SENSITIVE_KEY_PATTERN = /(password|token|cookie|secret|stripe|session|authorization|digitalfile|storage|fileid|previewimage|thumbnailfileid|requestbody|body)/i;
const MAX_STRING_LENGTH = 500;
const MAX_KEYS = 20;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sanitizePrimitive(value: unknown): string | number | boolean | null | undefined {
  if (value === null) return null;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value === "string") return value.length > MAX_STRING_LENGTH ? `${value.slice(0, MAX_STRING_LENGTH)}…` : value;
  if (value instanceof Date) return value.toISOString();
  return undefined;
}

export function sanitizeAuditValue(value: unknown, depth = 0): unknown {
  if (depth > 2) return "[truncated]";
  const primitive = sanitizePrimitive(value);
  if (primitive !== undefined || value === null) return primitive;

  if (Array.isArray(value)) {
    return value.slice(0, 10).map((item) => sanitizeAuditValue(item, depth + 1));
  }

  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value).slice(0, MAX_KEYS)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) continue;
      const sanitized = sanitizeAuditValue(child, depth + 1);
      if (sanitized !== undefined) out[key] = sanitized;
    }
    return out;
  }

  return undefined;
}

function isAction(value: string): value is AdminAuditAction {
  return (ADMIN_AUDIT_ACTIONS as readonly string[]).includes(value);
}
function isTargetType(value: string): value is AdminAuditTargetType {
  return (ADMIN_AUDIT_TARGET_TYPES as readonly string[]).includes(value);
}

function createAuditError(message: string, statusCode = 500) {
  return Object.assign(new Error(message), { statusCode });
}

export function buildAdminAuditRecord(input: AdminAuditRecordInput): AdminAuditRecordInput {
  if (typeof input.actorUserId !== "string" || !input.actorUserId.trim()) {
    throw createAuditError("Audit actor is required.");
  }
  if (!isAction(input.action)) {
    throw createAuditError("Invalid audit action.");
  }
  if (!isTargetType(input.targetType)) {
    throw createAuditError("Invalid audit target type.");
  }
  if (typeof input.targetId !== "string" || !input.targetId.trim()) {
    throw createAuditError("Audit target is required.");
  }

  const before = input.summary?.before ? (sanitizeAuditValue(input.summary.before) as Record<string, unknown>) : null;
  const after = input.summary?.after ? (sanitizeAuditValue(input.summary.after) as Record<string, unknown>) : null;
  const reason = typeof input.reason === "string" && input.reason.trim() ? input.reason.trim().slice(0, 500) : null;
  const requestId = typeof input.requestId === "string" && input.requestId.trim() ? input.requestId.trim().slice(0, 128) : null;

  return {
    actorUserId: input.actorUserId.trim(),
    action: input.action,
    targetType: input.targetType,
    targetId: input.targetId.trim(),
    summary: before || after ? { before: before ?? null, after: after ?? null } : null,
    reason,
    requestId,
  };
}

export async function recordAdminAudit(
  input: AdminAuditRecordInput,
  deps: { create?: (record: AdminAuditRecordInput) => Promise<unknown> } = {}
): Promise<void> {
  const record = buildAdminAuditRecord(input);
  const create = deps.create ?? adminAuditRepository.create.bind(adminAuditRepository);
  try {
    await create(record);
  } catch (error) {
    // Do not silently claim an action is audited if persistence fails.
    const err = createAuditError("Admin action completed but audit logging failed.", 500);
    (err as Error & { cause?: unknown }).cause = error;
    throw err;
  }
}
