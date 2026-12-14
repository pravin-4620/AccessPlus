import type { RequestHandler } from "express";
import type { Account } from "@accessplus/shared";
import { rateLimit } from "express-rate-limit";
import { ApiError } from "./errors.ts";
import type { Auth } from "../services/auth/index.ts";
export function protect(auth: Auth): RequestHandler {
  return async (req, res, next) => {
    res.locals.account = await auth.authenticate(
      req.cookies.ap_access,
      !!req.cookies.ap_refresh,
    );
    next();
  };
}
export function requireRole(role: Account["role"]): RequestHandler {
  return (_req, res, next) => {
    if (res.locals.account?.role !== role)
      throw new ApiError(403, "FORBIDDEN", "Administrator access required.");
    next();
  };
}
export function trustedOrigin(origin: string): RequestHandler {
  return (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      req.get("origin") !== origin
    )
      throw new ApiError(403, "ORIGIN", "Request origin is not allowed.");
    next();
  };
}
export const limitRequests = (limit: number) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    handler: (_req, _res, next) =>
      next(
        new ApiError(
          429,
          "RATE_LIMIT",
          "Too many requests. Please try again later.",
        ),
      ),
  });
