export const REVIEW_VISIBILITY_STATUSES = ["VISIBLE", "HIDDEN"] as const;

export type ReviewVisibilityStatus = (typeof REVIEW_VISIBILITY_STATUSES)[number];

export const DEFAULT_REVIEW_VISIBILITY_STATUS = "VISIBLE" as const;

export function isReviewVisibilityStatus(
  value: unknown
): value is ReviewVisibilityStatus {
  return value === "VISIBLE" || value === "HIDDEN";
}
