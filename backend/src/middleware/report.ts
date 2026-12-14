import { z } from "zod";
import {
  reportFeatures,
  observations,
  facility,
  maxPhotoBytes,
} from "@accessplus/shared";
import multer from "multer";
import type { RequestHandler } from "express";
import { nearQuery } from "./discovery.ts";
import { ApiError } from "./errors.ts";

export const feedQuery = nearQuery.pick({ page: true, limit: true }).extend({
  facilityId: facility.shape.id.optional(),
  feature: z.enum(reportFeatures).optional(),
  condition: z.enum(observations).optional(),
});
export const localFeedQuery = feedQuery.extend({
  lat: nearQuery.shape.lat,
  lng: nearQuery.shape.lng,
  radius: nearQuery.shape.radius,
});
export type FeedQuery =
  z.infer<typeof feedQuery> | z.infer<typeof localFeedQuery>;
const parse = multer({
  storage: multer.memoryStorage(),
  limits: {
    files: 1,
    fields: 1,
    fileSize: maxPhotoBytes + 1,
    fieldSize: 16384,
  },
}).single("photo");
export const multipart: RequestHandler = (req, res, next) => {
  if (!req.is("multipart/form-data")) return next();
  parse(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE")
      return next(
        new ApiError(413, "PHOTO_SIZE", "Photos must be 5 MB or smaller."),
      );
    if (err || typeof req.body?.report !== "string")
      return next(
        new ApiError(
          400,
          "INVALID_FORM",
          "Send one report and at most one photo.",
        ),
      );
    try {
      req.body = JSON.parse(req.body.report);
    } catch {
      return next(new ApiError(400, "INVALID_JSON", "Invalid report data."));
    }
    next();
  });
};
