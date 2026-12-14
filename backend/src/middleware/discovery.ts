import { z } from "zod";
import { features, categories, conditions, lng, lat } from "@accessplus/shared";
import type { RequestHandler } from "express";
import { ApiError } from "./errors.ts";
const numeric = z
  .string()
  .trim()
  .regex(/^-?\d+(\.\d+)?$/)
  .transform(Number);
const base = z.strictObject({
  q: z.string().trim().max(100).optional(),
  category: z.enum(categories).optional(),
  feature: z.enum(features).optional(),
  status: z.enum(conditions).optional(),
  page: numeric.pipe(z.int().min(1).max(10000)).default(1),
  limit: numeric.pipe(z.int().min(1).max(100)).default(30),
});
const bounds = z
  .string()
  .transform((s) => s.split(","))
  .pipe(
    z.tuple([
      numeric.pipe(lng),
      numeric.pipe(lat),
      numeric.pipe(lng),
      numeric.pipe(lat),
    ]),
  )
  .refine(([w, s, e, n]) => w < e && s < n);
export const listQuery = base.extend({
  bbox: bounds.optional(),
  sort: z.enum(["name", "newest"]).default("name"),
});
export const nearQuery = base.extend({
  lat: numeric.pipe(lat),
  lng: numeric.pipe(lng),
  radius: numeric.pipe(z.number().positive().max(50000)).default(3000),
});
export type Discovery = z.infer<typeof listQuery> | z.infer<typeof nearQuery>;
export function validateQuery(schema: z.ZodType): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse(req.query);
    if (!result.success)
      throw new ApiError(
        400,
        "INVALID_QUERY",
        "Check the search parameters and coordinate ranges.",
      );
    res.locals.query = result.data;
    next();
  };
}
export const validateId: RequestHandler = (req, res, next) => {
  const id = z
    .string()
    .regex(/^[a-f\d]{24}$/i)
    .safeParse(req.params.id);
  if (!id.success)
    throw new ApiError(400, "INVALID_ID", "Invalid resource ID.");
  res.locals.id = id.data;
  next();
};
