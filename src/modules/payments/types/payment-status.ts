export const PAYMENT_STATUSES = [
  "INITIATED",
  "PENDING",
  "SUCCEEDED",
  "FAILED",
  "CANCELLED",
  "EXPIRED",
  "REFUNDED",
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const DEFAULT_PAYMENT_STATUS = "INITIATED" as const;
export const SUCCEEDED_PAYMENT_STATUS = "SUCCEEDED" as const;

export function isPaymentStatus(value: unknown): value is PaymentStatus {
  return (
    value === "INITIATED" ||
    value === "PENDING" ||
    value === "SUCCEEDED" ||
    value === "FAILED" ||
    value === "CANCELLED" ||
    value === "EXPIRED" ||
    value === "REFUNDED"
  );
}

export const PAYMENT_STATUS_TRANSITIONS: Readonly<
  Record<PaymentStatus, readonly PaymentStatus[]>
> = {
  INITIATED: ["PENDING", "SUCCEEDED", "FAILED", "CANCELLED", "EXPIRED"],
  PENDING: ["SUCCEEDED", "FAILED", "CANCELLED", "EXPIRED"],
  SUCCEEDED: ["REFUNDED"],
  FAILED: [],
  CANCELLED: [],
  EXPIRED: [],
  REFUNDED: [],
};

export function canTransitionPaymentStatus(
  from: PaymentStatus,
  to: PaymentStatus
): boolean {
  return PAYMENT_STATUS_TRANSITIONS[from].includes(to);
}
