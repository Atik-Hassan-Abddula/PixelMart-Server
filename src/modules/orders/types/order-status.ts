export const ORDER_PAYMENT_STATUSES = [
  "PENDING_PAYMENT",
  "PAID",
  "FAILED",
  "CANCELLED",
  "REFUNDED",
] as const;

export type OrderPaymentStatus = (typeof ORDER_PAYMENT_STATUSES)[number];

export const DEFAULT_ORDER_PAYMENT_STATUS = "PENDING_PAYMENT" as const;
export const PAID_ORDER_PAYMENT_STATUS = "PAID" as const;

export function isOrderPaymentStatus(
  value: unknown
): value is OrderPaymentStatus {
  return (
    value === "PENDING_PAYMENT" ||
    value === "PAID" ||
    value === "FAILED" ||
    value === "CANCELLED" ||
    value === "REFUNDED"
  );
}

export const ORDER_PAYMENT_STATUS_TRANSITIONS: Readonly<
  Record<OrderPaymentStatus, readonly OrderPaymentStatus[]>
> = {
  PENDING_PAYMENT: ["PAID", "FAILED", "CANCELLED"],
  PAID: ["REFUNDED"],
  FAILED: ["PENDING_PAYMENT", "CANCELLED"],
  CANCELLED: [],
  REFUNDED: [],
};

export function canTransitionOrderPaymentStatus(
  from: OrderPaymentStatus,
  to: OrderPaymentStatus
): boolean {
  return ORDER_PAYMENT_STATUS_TRANSITIONS[from].includes(to);
}
