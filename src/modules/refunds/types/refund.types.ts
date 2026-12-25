export const REFUND_STATUSES = ["PENDING", "APPROVED", "REJECTED", "PROCESSED"] as const;

export type RefundStatus = (typeof REFUND_STATUSES)[number];

export function isRefundStatus(value: unknown): value is RefundStatus {
  return (
    value === "PENDING" ||
    value === "APPROVED" ||
    value === "REJECTED" ||
    value === "PROCESSED"
  );
}
