export const NOTIFICATION_TYPES = ["PRODUCT_UPDATED"] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface NotificationListFilters {
  page?: number;
  limit?: number;
}
