import { Router, type RequestHandler } from "express";
import type { Connection } from "mongoose";
import { profileEdit, contributionQuery } from "@accessplus/shared";
import { validateBody } from "../middleware/validation.ts";
import { validateQuery } from "../middleware/discovery.ts";
import { limitRequests } from "../middleware/auth.ts";
import { userService } from "../services/users.ts";
import { userController } from "../controllers/users.ts";

export function userRoutes(
  db: Connection,
  production: boolean,
  signedIn: RequestHandler,
) {
  const router = Router();
  const controller = userController(userService(db, production));
  router.patch(
    "/users/me",
    signedIn,
    limitRequests(25),
    validateBody(profileEdit),
    controller.rename,
  );
  router.get(
    "/users/me/contributions",
    signedIn,
    validateQuery(contributionQuery),
    controller.contributions,
  );
  return router;
}
