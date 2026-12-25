export const ADMIN_AUDIT_ACTIONS = [
  "USER_STATUS_CHANGED",
  "USER_ROLE_CHANGED",
  "SELLER_APPLICATION_APPROVED",
  "SELLER_APPLICATION_REJECTED",
  "PRODUCT_APPROVED",
  "PRODUCT_REJECTED",
  "PRODUCT_ARCHIVED",
  "CATEGORY_CREATED",
  "CATEGORY_UPDATED",
  "CATEGORY_DEACTIVATED",
  "REVIEW_VISIBILITY_CHANGED",
  "REVIEW_REMOVED",
  "SELLER_VERIFICATION_APPROVED",
  "SELLER_VERIFICATION_REJECTED",
  "REFUND_APPROVED",
  "REFUND_REJECTED",
  "REFUND_PROCESSED",
] as const;

export type AdminAuditAction = (typeof ADMIN_AUDIT_ACTIONS)[number];

export const ADMIN_AUDIT_TARGET_TYPES = [
  "USER",
  "SELLER_APPLICATION",
  "PRODUCT",
  "CATEGORY",
  "REVIEW",
  "SELLER_VERIFICATION",
  "REFUND",
] as const;

export type AdminAuditTargetType = (typeof ADMIN_AUDIT_TARGET_TYPES)[number];

export interface AdminAuditRecordInput {
  actorUserId: string;
  action: AdminAuditAction;
  targetType: AdminAuditTargetType;
  targetId: string;
  summary?: {
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
  } | null;
  reason?: string | null;
  requestId?: string | null;
}
