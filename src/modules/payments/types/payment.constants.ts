export const PAYMENT_PROVIDERS = ["STRIPE"] as const;
export type PaymentProvider = (typeof PAYMENT_PROVIDERS)[number];

export const DEFAULT_PAYMENT_PROVIDER = "STRIPE" as const;

export const PAYMENT_CURRENCY_CODE_PATTERN = /^[A-Z]{3}$/;
export const DEFAULT_PAYMENT_CURRENCY = "USD";

export const STRIPE_CHECKOUT_SESSION_ID_MAX_LENGTH = 255;
export const STRIPE_PAYMENT_INTENT_ID_MAX_LENGTH = 255;
export const STRIPE_EVENT_ID_MAX_LENGTH = 255;
export const STRIPE_EVENT_TYPE_MAX_LENGTH = 255;
