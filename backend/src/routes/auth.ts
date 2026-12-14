import { Router } from "express";
import { loginInput, registerInput } from "@accessplus/shared";
import { z } from "zod";
import type { Env } from "../config/env.ts";
import type { Auth } from "../services/auth/index.ts";
import { authController } from "../controllers/auth.ts";
import { protect, limitRequests } from "../middleware/auth.ts";
import { validateBody } from "../middleware/validation.ts";
export function accountRoutes(auth: Auth, env: Env) {
  const router = Router();
  const controller = authController(auth, env.NODE_ENV === "production");
  const signedIn = protect(auth);
  const credentials = limitRequests(20);
  const empty = validateBody(z.strictObject({}));
  router.post(
    "/auth/register",
    credentials,
    validateBody(registerInput),
    controller.register,
  );
  router.post(
    "/auth/login",
    credentials,
    validateBody(loginInput),
    controller.login,
  );
  router.post("/auth/refresh", limitRequests(120), empty, controller.refresh);
  router.post("/auth/logout", empty, controller.logout);
  router.get(["/auth/me", "/users/me"], signedIn, controller.me);
  return router;
}
