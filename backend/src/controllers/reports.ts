import type { RequestHandler } from "express";
import { reportResponse, reportsResponse } from "@accessplus/shared";
import type { reportService } from "../services/reports.ts";
export function reportController(service: ReturnType<typeof reportService>) {
  const list =
    (mine = false): RequestHandler =>
    async (_, res) => {
      const page = await service.list(
        res.locals.query,
        mine ? res.locals.account.id : undefined,
      );
      res.json(
        reportsResponse.parse({
          success: true,
          message: "Community observations",
          ...page,
        }),
      );
    };
  const detail: RequestHandler = async (_, res) => {
    res.json(
      reportResponse.parse({
        success: true,
        message: "Report details",
        data: await service.detail(res.locals.id),
        meta: {},
      }),
    );
  };
  const save: RequestHandler = async (req, res) => {
    const { id, account } = res.locals;
    const data = id
      ? await service.edit(account.id, id, req.body, req.file)
      : await service.create(account.id, req.body, req.file);
    res.status(id ? 200 : 201).json(
      reportResponse.parse({
        success: true,
        message: id ? "Report updated" : "Report submitted",
        data,
        meta: {},
      }),
    );
  };
  return { list, detail, save };
}
