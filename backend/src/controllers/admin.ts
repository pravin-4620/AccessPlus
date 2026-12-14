import type { RequestHandler } from "express";
import {
  analyticsResponse,
  adminReports,
  moderationResult,
  accessResult,
  auditResponse,
  directory,
} from "@accessplus/shared";
import type { adminService } from "../services/admin.ts";
export function adminController(service: ReturnType<typeof adminService>) {
  const summary: RequestHandler = async (_, res) => {
    const data = await service.overview(res.locals.query.period);
    res.json(
      analyticsResponse.parse({
        success: true,
        message: "Reporting analytics",
        data,
        meta: {},
      }),
    );
  };
  const reports: RequestHandler = async (_, res) => {
    const result = await service.queue(res.locals.query);
    res.json(
      adminReports.parse({
        success: true,
        message: "Moderation queue",
        ...result,
      }),
    );
  };
  const users: RequestHandler = async (_, res) => {
    const data = await service.users(res.locals.query);
    res.json(
      directory.parse({
        success: true,
        message: "User directory",
        data,
        meta: {},
      }),
    );
  };
  const access: RequestHandler = async (req, res) => {
    const data = await service.access(
      res.locals.account,
      res.locals.id,
      req.body,
    );
    res.json(
      accessResult.parse({
        success: true,
        message: "Account access updated",
        data,
        meta: {},
      }),
    );
  };
  const moderate: RequestHandler = async (req, res) => {
    const data = await service.moderate(
      res.locals.account,
      res.locals.id,
      req.body,
    );
    res.json(
      moderationResult.parse({
        success: true,
        message: "Review recorded",
        data,
        meta: {},
      }),
    );
  };
  const logs: RequestHandler = async (_, res) => {
    const result = await service.logs(res.locals.query);
    res.json(
      auditResponse.parse({
        success: true,
        message: "Administrative history",
        ...result,
      }),
    );
  };
  return { summary, reports, moderate, access, users, logs };
}
