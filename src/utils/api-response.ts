
import type { Response } from "express";

interface ApiResponseOptions<T> {
  success: boolean;
  message: string;
  data?: T;
}

export function sendResponse<T>(
  res: Response,
  statusCode: number,
  options: ApiResponseOptions<T>
) {
  return res.status(statusCode).json({
    success: options.success,
    message: options.message,
    ...(options.data !== undefined ? { data: options.data } : {}),
  });
}
