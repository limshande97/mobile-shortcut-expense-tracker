import type { RequestHandler } from "express";
import { logger } from "../utils/logger";

export const requestLogger: RequestHandler = (req, res, next) => {
  const startedAt = Date.now();
  logger.info("request.received", { method: req.method, path: req.path });

  res.on("finish", () => {
    logger.info("request.completed", {
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs: Date.now() - startedAt,
    });
  });
  next();
};
