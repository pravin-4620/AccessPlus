import { verificationController } from "../controllers/verification.ts";
import { verificationService } from "../services/verification.ts";
import { checkKinds, checkInput } from "@accessplus/shared";
import { validatePage } from "../middleware/validation.ts";
import { Router, type RequestHandler } from "express";
import type { Connection } from "mongoose";
import type { Env } from "../config/env.ts";
import { createReport, editReport } from "@accessplus/shared";
import { reportController } from "../controllers/reports.ts";
import { reportService } from "../services/reports.ts";
import { validateId, validateQuery } from "../middleware/discovery.ts";
import { validateBody } from "../middleware/validation.ts";
import { feedQuery, localFeedQuery, multipart } from "../middleware/report.ts";
import { limitRequests } from "../middleware/auth.ts";

export function reportRoutes(
  db: Connection,
  env: Env,
  signedIn: RequestHandler,
) {
  const router = Router();
  const controller = reportController(reportService(db, env));
  const limit = limitRequests(40);
  router.get("/reports", validateQuery(feedQuery), controller.list());
  router.get(
    "/reports/nearby",
    validateQuery(localFeedQuery),
    controller.list(),
  );
  router.get("/reports/:id", validateId, controller.detail);
  router.get(
    "/users/me/reports",
    signedIn,
    validateQuery(feedQuery),
    controller.list(true),
  );
  router.post(
    "/reports",
    signedIn,
    limit,
    multipart,
    validateBody(createReport),
    controller.save,
  );
  router.patch(
    "/reports/:id",
    signedIn,
    validateId,
    limit,
    multipart,
    validateBody(editReport),
    controller.save,
  );
  const checks = verificationController(
    verificationService(db, env.NODE_ENV === "production"),
  );
  router.get(
    "/reports/:id/verifications",
    validateId,
    validatePage,
    checks.activity,
  );
  router.get(
    "/users/me/reports/:id/verifications",
    signedIn,
    validateId,
    validatePage,
    checks.activity,
  );
  for (const kind of checkKinds)
    router.post(
      "/reports/:id/" + kind,
      signedIn,
      limit,
      validateId,
      validateBody(checkInput),
      checks.submit(kind),
      checks.activity,
    );
  return router;
}
