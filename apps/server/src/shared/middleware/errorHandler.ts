import type { ErrorRequestHandler } from "express";
import { MulterError } from "multer";
import type { ApiResponse } from "@sip/shared-types";
import { AppError } from "../errors/AppError";
import { logger } from "../logger";

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    const body: ApiResponse = { success: false, error: err.message };
    if (err.code) body.code = err.code;
    if (err.data) body.data = err.data;
    res.status(err.statusCode).json(body);
    return;
  }

  // Lỗi của multer (middleware/upload.ts) là lỗi đầu vào, không phải lỗi server.
  if (err instanceof MulterError) {
    const tooLarge = err.code === "LIMIT_FILE_SIZE";
    const body: ApiResponse = {
      success: false,
      error: tooLarge ? "File vượt quá dung lượng tối đa 5MB" : "File tải lên không hợp lệ",
      code: tooLarge ? "FILE_TOO_LARGE" : "INVALID_UPLOAD",
    };
    res.status(400).json(body);
    return;
  }

  const message = err instanceof Error ? err.message : "Unknown error";
  logger.error("Unhandled error", { message, stack: err instanceof Error ? err.stack : undefined });

  const body: ApiResponse = { success: false, error: "Internal server error" };
  res.status(500).json(body);
};
