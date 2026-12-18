export const SELLER_APPLICATION_STATUSES = [
  "PENDING",
  "APPROVED",
  "REJECTED",
] as const;

export type SellerApplicationStatus =
  (typeof SELLER_APPLICATION_STATUSES)[number];

export function isSellerApplicationStatus(
  value: unknown
): value is SellerApplicationStatus {
  return (
    value === "PENDING" ||
    value === "APPROVED" ||
    value === "REJECTED"
  );
}
