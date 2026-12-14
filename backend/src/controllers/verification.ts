import type { RequestHandler } from "express";
import { checksResponse, type CheckKind } from "@accessplus/shared";
import type { verificationService } from "../services/verification.ts";
export function verificationController(
  service: ReturnType<typeof verificationService>,
) {
  const activity: RequestHandler = async (_, res) => {
    const data = await service.activity(
      res.locals.id,
      res.locals.page ?? 1,
      res.locals.account?.id,
    );
    res.json(
      checksResponse.parse({
        success: true,
        message: "Community checks",
        data,
        meta: {},
      }),
    );
  };
  const submit =
    (kind: CheckKind): RequestHandler =>
    async (req, res, next) => {
      await service.check(
        res.locals.id,
        res.locals.account.id,
        kind,
        req.body.revision,
      );
      res.status(201);
      next();
    };
  return { activity, submit };
}
