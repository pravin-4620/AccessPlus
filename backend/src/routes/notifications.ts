import { Router, type RequestHandler } from "express";
import { z } from "zod";
import type { Connection } from "mongoose";
import { validateId } from "../middleware/discovery.ts";
import { validateBody, validatePage } from "../middleware/validation.ts";
import { limitRequests } from "../middleware/auth.ts";
import { notificationController } from "../controllers/notifications.ts";
import { notificationService } from "../services/notifications.ts";
export function notificationRoutes(
  db: Connection,
  production: boolean,
  signedIn: RequestHandler,
) {
  const router = Router(),
    controller = notificationController(notificationService(db, production));
  router.get("/notifications", signedIn, validatePage, controller.list);
  router.patch(
    "/notifications/:id/read",
    signedIn,
    limitRequests(90),
    validateId,
    validateBody(z.strictObject({})),
    controller.read,
  );
  return router;
}
