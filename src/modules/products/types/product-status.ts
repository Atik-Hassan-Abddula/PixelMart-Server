export const PRODUCT_STATUSES = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "ARCHIVED",
] as const;

export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const DEFAULT_PRODUCT_STATUS = "PENDING" as const;
export const PUBLIC_PRODUCT_STATUS = "APPROVED" as const;

export function isProductStatus(value: unknown): value is ProductStatus {
  return (
    value === "PENDING" ||
    value === "APPROVED" ||
    value === "REJECTED" ||
    value === "ARCHIVED"
  );
}

export function isPublicProductStatus(value: unknown): boolean {
  return value === PUBLIC_PRODUCT_STATUS;
}

export function getPublicProductStatusFilter(): {
  status: typeof PUBLIC_PRODUCT_STATUS;
} {
  return { status: PUBLIC_PRODUCT_STATUS };
}

export interface SellerProductUpdateReset {
  status: typeof DEFAULT_PRODUCT_STATUS;
  rejectionReason: null;
}

/**
 * Seller edits to substantive product fields must return the product to
 * moderation and discard any previous admin rejection reason.
 */
export function getSellerProductUpdateReset(): SellerProductUpdateReset {
  return {
    status: DEFAULT_PRODUCT_STATUS,
    rejectionReason: null,
  };
}
