export const STRIPE_WEBHOOK_PROVIDERS = ["STRIPE"] as const;
export type StripeWebhookProvider = (typeof STRIPE_WEBHOOK_PROVIDERS)[number];

export const STRIPE_WEBHOOK_EVENT_STATUSES = [
  "PENDING",
  "PROCESSING",
  "PROCESSED",
  "FAILED",
] as const;

export type StripeWebhookEventStatus =
  (typeof STRIPE_WEBHOOK_EVENT_STATUSES)[number];

export const DEFAULT_STRIPE_WEBHOOK_EVENT_STATUS = "PENDING" as const;
