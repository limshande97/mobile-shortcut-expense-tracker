import { timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";
import { getEnv } from "../config/env";
import { ApiError } from "../utils/api-error";

function matchesApiKey(provided: string, expected: string): boolean {
  const providedBuffer = Buffer.from(provided);
  const expectedBuffer = Buffer.from(expected);
  return providedBuffer.length === expectedBuffer.length
    && timingSafeEqual(providedBuffer, expectedBuffer);
}

export const requireApiKey: RequestHandler = (req, _res, next) => {
  const provided = req.header("X-API-Key");
  if (!provided || !matchesApiKey(provided, getEnv().API_KEY)) {
    next(new ApiError(401, "UNAUTHORIZED", "A valid X-API-Key header is required"));
    return;
  }
  next();
};
