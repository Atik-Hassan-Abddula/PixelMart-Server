export interface ParsedDateRange {
  from?: Date;
  to?: Date;
}

export interface DateRangeParseError {
  error: string;
}

const MAX_DATE_RANGE_DAYS_DEFAULT = 366;

export function parseIsoDateParam(value: unknown, field: "from" | "to"): Date | undefined | DateRangeParseError {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") return { error: `${field} must be a valid ISO date.` };
  const raw = value.trim();
  if (!raw) return undefined;
  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(raw);
  const d = new Date(isDateOnly ? `${raw}T00:00:00.000Z` : raw);
  if (Number.isNaN(d.getTime())) return { error: `${field} must be a valid ISO date.` };
  if (isDateOnly && field === "to") {
    d.setUTCHours(23, 59, 59, 999);
  }
  return d;
}

export function parseDateRange(
  fromValue: unknown,
  toValue: unknown,
  maxDays = MAX_DATE_RANGE_DAYS_DEFAULT,
): ParsedDateRange | DateRangeParseError {
  const fromParsed = parseIsoDateParam(fromValue, "from");
  if (fromParsed && "error" in fromParsed) return fromParsed;
  const toParsed = parseIsoDateParam(toValue, "to");
  if (toParsed && "error" in toParsed) return toParsed;
  const from = fromParsed as Date | undefined;
  const to = toParsed as Date | undefined;
  if (from && to && from.getTime() > to.getTime()) {
    return { error: "`from` must be less than or equal to `to`." };
  }
  if (from && to && (to.getTime() - from.getTime()) > maxDays * 24 * 60 * 60 * 1000) {
    return { error: `Date range cannot exceed ${maxDays} days.` };
  }
  return { ...(from ? { from } : {}), ...(to ? { to } : {}) };
}
