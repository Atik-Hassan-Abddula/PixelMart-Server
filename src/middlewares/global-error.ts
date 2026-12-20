import type { ErrorRequestHandler } from "express";

export function sanitizeDiagnosticText(value: string): string {
  let out = value;
  // Redact MongoDB connection strings with credentials.
  out = out.replace(/mongodb(?:\+srv)?:\/\/[^\s"'<>]+/gi, "[REDACTED_MONGODB_URI]");
  // Redact obvious credentialed URL userinfo (fallback).
  out = out.replace(/\/\/([^/\s:@]+):([^@\s/]+)@/g, "//[REDACTED_USER]:[REDACTED_PASSWORD]@");
  // Redact common secret-like key/value patterns.
  out = out.replace(/\b(authorization|cookie|set-cookie|password|secret|token|api[_-]?key)\b\s*[:=]\s*[^\s,;]+/gi, "$1=[REDACTED]");
  return out;
}

function getSafeRequestId(req: { headers?: Record<string, unknown> }): string | undefined {
  const headers = req.headers ?? {};
  const candidates = [headers["x-vercel-id"], headers["x-request-id"]];
  for (const value of candidates) {
    if (typeof value === "string" && value.trim()) return value.trim().slice(0, 200);
    if (Array.isArray(value) && typeof value[0] === "string" && value[0].trim()) return value[0].trim().slice(0, 200);
  }
  return undefined;
}

function getErrorName(error: unknown): string {
  if (error instanceof Error && error.name) return error.name;
  if (typeof error === "object" && error !== null && "name" in error && typeof (error as { name?: unknown }).name === "string") {
    return (error as { name: string }).name;
  }
  return "Error";
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return sanitizeDiagnosticText(error.message);
  if (typeof error === "object" && error !== null && "message" in error && typeof (error as { message?: unknown }).message === "string") {
    return sanitizeDiagnosticText((error as { message: string }).message);
  }
  return "Unknown error";
}

function getSafeStack(error: unknown): string | undefined {
  if (!(error instanceof Error) || !error.stack) return undefined;
  const sanitized = sanitizeDiagnosticText(error.stack);
  // Keep logs bounded.
  const max = 4000;
  return sanitized.length > max ? `${sanitized.slice(0, max)}...[truncated]` : sanitized;
}

export const globalErrorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  const statusCode =
    typeof (error as { statusCode?: unknown })?.statusCode === "number" &&
    (error as { statusCode: number }).statusCode >= 400 &&
    (error as { statusCode: number }).statusCode <= 599
      ? (error as { statusCode: number }).statusCode
      : 500;

  const message =
    statusCode === 500
      ? "Internal Server Error"
      : (error instanceof Error && error.message) || "Something went wrong";

  // Minimal structured diagnostic log (server-side only). No secrets/DB URI/body/headers dumped.
  const logEntry = {
    level: "error",
    type: "api_error",
    timestamp: new Date().toISOString(),
    method: req.method,
    path: req.path || req.originalUrl?.split("?")[0] || "unknown",
    statusCode,
    requestId: getSafeRequestId(req as unknown as { headers?: Record<string, unknown> }),
    errorName: getErrorName(error),
    errorMessage: getErrorMessage(error),
    ...(statusCode >= 500 ? { stack: getSafeStack(error) } : {}),
  };
  console.error(JSON.stringify(logEntry));

  res.status(statusCode).json({
    success: false,
    message,
  });
};
