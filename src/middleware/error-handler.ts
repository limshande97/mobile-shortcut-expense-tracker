import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { ApiError } from "../utils/api-error";
import { logger } from "../utils/logger";

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new ApiError(404, "NOT_FOUND", `Route ${req.method} ${req.path} was not found`));
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    logger.warn("request.validation.failed", { issueCount: error.issues.length });
    res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed",
        details: error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
    });
    return;
  }

  if (error instanceof ApiError) {
    logger.warn("request.api-error", { status: error.statusCode, code: error.code });
    res.status(error.statusCode).json({
      success: false,
      error: {
        code: error.code,
        message: error.message,
        ...(error.details !== undefined ? { details: error.details } : {}),
      },
    });
    return;
  }

  const httpError = error as { status?: number; type?: string };
  if (error instanceof SyntaxError && httpError.status === 400) {
    logger.warn("request.json.failed", { code: "INVALID_JSON" });
    res.status(400).json({
      success: false,
      error: { code: "INVALID_JSON", message: "Request body contains invalid JSON" },
    });
    return;
  }

  if (httpError.status === 413 || httpError.type === "entity.too.large") {
    logger.warn("request.payload.failed", { code: "PAYLOAD_TOO_LARGE" });
    res.status(413).json({
      success: false,
      error: { code: "PAYLOAD_TOO_LARGE", message: "Request body exceeds the 10 MB limit" },
    });
    return;
  }

  logger.error("request.unexpected-error", {
    errorName: error instanceof Error ? error.name : "UnknownError",
  });
  res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred",
    },
  });
};
