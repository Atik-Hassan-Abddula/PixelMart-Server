import type { ErrorRequestHandler } from "express";

export const globalErrorHandler: ErrorRequestHandler = (
  error,
  _req,
  res,
  _next
) => {
  const statusCode =
    typeof error.statusCode === "number" &&
    error.statusCode >= 400 &&
    error.statusCode <= 599
      ? error.statusCode
      : 500;

  const message =
    statusCode === 500
      ? "Internal Server Error"
      : error.message || "Something went wrong";

  if (process.env.NODE_ENV !== "production") {
    console.error("API Error:", error);
  }

  res.status(statusCode).json({
    success: false,
    message,
  });
};
