import type { RequestHandler } from "express";
import type { Connection } from "mongoose";
import { health } from "@accessplus/shared";
import { checkDatabase } from "../services/readiness.ts";
export function getHealth(db: Connection): RequestHandler {
  return async (_req, res) => {
    res.set("Cache-Control", "no-store");
    const data = await checkDatabase(db);
    res.json(
      health.parse({
        success: true,
        message: "AccessPlus is ready",
        data,
        meta: {},
      }),
    );
  };
}
