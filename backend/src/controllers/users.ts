import type { RequestHandler } from "express";
import { identity, contributionsResponse } from "@accessplus/shared";
import type { userService } from "../services/users.ts";

export function userController(service: ReturnType<typeof userService>) {
  const rename: RequestHandler = async (req, res) => {
    const data = await service.rename(res.locals.account.id, req.body.name);
    res.json(
      identity.parse({
        success: true,
        message: "Profile updated",
        data,
        meta: {},
      }),
    );
  };
  const contributions: RequestHandler = async (_, res) => {
    const result = await service.contributions(
      res.locals.account.id,
      res.locals.query,
    );
    res.json(
      contributionsResponse.parse({
        success: true,
        message: "Your contributions",
        ...result,
      }),
    );
  };
  return { rename, contributions };
}
