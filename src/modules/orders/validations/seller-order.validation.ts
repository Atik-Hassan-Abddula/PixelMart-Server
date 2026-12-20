import { z } from "zod";
import { ORDER_PAYMENT_STATUSES, type OrderPaymentStatus } from "../types/order-status.js";

const paymentStatusSchema = z.enum(ORDER_PAYMENT_STATUSES);

export interface SellerOrderListQuery {
  page: number;
  limit: number;
  paymentStatus?: OrderPaymentStatus;
  search?: string;
  from?: Date;
  to?: Date;
}

export interface SellerAnalyticsQuery {
  from?: Date;
  to?: Date;
  months: number;
}

function parsePositiveInt(value: unknown, fallback: number): number {
  if (typeof value !== "string" || value.trim() === "") return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) return NaN;
  return n;
}

function parseDate(value: unknown): Date | undefined | "INVALID" {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") return "INVALID";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "INVALID";
  return d;
}

export function parseSellerOrderListQuery(query: Record<string, unknown>):
  | { success: true; data: SellerOrderListQuery }
  | { success: false; errors: string[] } {
  const errors: string[] = [];
  const page = parsePositiveInt(query.page, 1);
  const limit = parsePositiveInt(query.limit, 10);
  if (!Number.isFinite(page) || page < 1) errors.push("page must be a positive integer.");
  if (!Number.isFinite(limit) || limit < 1 || limit > 100) errors.push("limit must be an integer between 1 and 100.");

  let paymentStatus: OrderPaymentStatus | undefined;
  if (query.paymentStatus !== undefined && query.paymentStatus !== "") {
    const parsed = paymentStatusSchema.safeParse(query.paymentStatus);
    if (!parsed.success) errors.push("paymentStatus is invalid.");
    else paymentStatus = parsed.data;
  }

  let search: string | undefined;
  if (query.search !== undefined && query.search !== "") {
    if (typeof query.search !== "string") {
      errors.push("search must be a string.");
    } else {
      const trimmed = query.search.trim();
      if (trimmed.length > 100) errors.push("search must be 100 characters or fewer.");
      else if (trimmed) search = trimmed;
    }
  }

  const from = parseDate(query.from);
  const to = parseDate(query.to);
  if (from === "INVALID") errors.push("from must be a valid ISO date.");
  if (to === "INVALID") errors.push("to must be a valid ISO date.");
  if (from instanceof Date && to instanceof Date && from > to) errors.push("from must be before or equal to to.");

  if (errors.length > 0) return { success: false, errors };
  return {
    success: true,
    data: {
      page,
      limit,
      ...(paymentStatus ? { paymentStatus } : {}),
      ...(search ? { search } : {}),
      ...(from instanceof Date ? { from } : {}),
      ...(to instanceof Date ? { to } : {}),
    },
  };
}

export function parseSellerAnalyticsQuery(query: Record<string, unknown>):
  | { success: true; data: SellerAnalyticsQuery }
  | { success: false; errors: string[] } {
  const errors: string[] = [];
  const from = parseDate(query.from);
  const to = parseDate(query.to);
  if (from === "INVALID") errors.push("from must be a valid ISO date.");
  if (to === "INVALID") errors.push("to must be a valid ISO date.");
  if (from instanceof Date && to instanceof Date && from > to) errors.push("from must be before or equal to to.");

  let months = 12;
  if (query.months !== undefined && query.months !== "") {
    const n = parsePositiveInt(query.months, 12);
    if (!Number.isFinite(n) || n < 1 || n > 24) errors.push("months must be an integer between 1 and 24.");
    else months = n;
  }

  if (errors.length > 0) return { success: false, errors };
  return {
    success: true,
    data: {
      ...(from instanceof Date ? { from } : {}),
      ...(to instanceof Date ? { to } : {}),
      months,
    },
  };
}
