import { Router, type RequestHandler } from "express";
import type { Connection } from "mongoose";
import { moderationInput, accessInput } from "@accessplus/shared";
import { adminController } from "../controllers/admin.ts";
import { adminService } from "../services/admin.ts";
import { requireRole, limitRequests } from "../middleware/auth.ts";
import { validateQuery, validateId } from "../middleware/discovery.ts";
import { validateBody } from "../middleware/validation.ts";
import { queueQuery, periodQuery, adminSearch } from "../middleware/admin.ts";
export function adminRoutes(
  db: Connection,
  production: boolean,
  signedIn: RequestHandler,
) {
  const router = Router();
  const c = adminController(adminService(db, production));
  const limit = limitRequests(60);
  router.use(signedIn, requireRole("admin"));
  router.get("/analytics", validateQuery(periodQuery), c.summary);
  router.get("/reports", validateQuery(queueQuery), c.reports);
  router.patch(
    "/reports/:id/moderate",
    limit,
    validateId,
    validateBody(moderationInput),
    c.moderate,
  );
  router.get("/users", validateQuery(adminSearch), c.users);
  router.patch(
    "/users/:id/access",
    limit,
    validateId,
    validateBody(accessInput),
    c.access,
  );
  router.get("/logs", validateQuery(adminSearch), c.logs);
  return router;
}
