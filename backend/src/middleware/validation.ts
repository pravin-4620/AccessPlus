import type { RequestHandler } from "express";
import { z } from "zod";
import { ApiError } from "./errors.ts";
export function validateBody(schema: z.ZodType): RequestHandler {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success)
      throw new ApiError(
        400,
        "INVALID_INPUT",
        parsed.error.issues[0]?.message ?? "Invalid request.",
      );
    req.body = parsed.data;
    next();
  };
}
const pagination = z.strictObject({
  page: z.coerce.number().int().min(1).max(100000).default(1),
});
export const validatePage: RequestHandler = (req, res, next) => {
  const parsed = pagination.safeParse(req.query);
  if (!parsed.success)
    throw new ApiError(400, "INVALID_PAGE", "Invalid page number.");
  res.locals.page = parsed.data.page;
  next();
};
