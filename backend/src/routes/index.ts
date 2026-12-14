import { Router } from "express";
import type { Connection } from "mongoose";
import { getHealth } from "../controllers/health.ts";
export function routes(db: Connection) {
  const router = Router();
  router.get("/health", getHealth(db));
  return router;
}
