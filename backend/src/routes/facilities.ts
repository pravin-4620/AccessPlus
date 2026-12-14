import { Router, type RequestHandler } from "express";
import { z } from "zod";
import type { Connection } from "mongoose";
import type { Env } from "../config/env.ts";
import { facilityInput, facilityPatch } from "@accessplus/shared";
import { requireRole, limitRequests } from "../middleware/auth.ts";
import { validateBody } from "../middleware/validation.ts";
import {
  validateQuery,
  validateId,
  nearQuery,
  listQuery,
} from "../middleware/discovery.ts";
import { facilityController } from "../controllers/facilities.ts";
export function facilityRoutes(
  db: Connection,
  env: Env,
  signedIn: RequestHandler,
) {
  const router = Router();
  const controller = facilityController(db, env);
  const admin = [signedIn, requireRole("admin")];
  router.get(
    "/geocoding/search",
    limitRequests(60),
    validateQuery(z.strictObject({ q: z.string().trim().min(3).max(100) })),
    controller.areas,
  );
  router.get("/facilities", validateQuery(listQuery), controller.list);
  router.get("/facilities/nearby", validateQuery(nearQuery), controller.list);
  router.get("/facilities/:id", validateId, controller.get);
  router.post(
    "/facilities",
    admin,
    validateBody(facilityInput),
    controller.save,
  );
  router.patch(
    "/facilities/:id",
    admin,
    validateId,
    validateBody(facilityPatch),
    controller.save,
  );
  return router;
}
