import type { RequestHandler } from "express";
import { notificationsResponse, readResponse } from "@accessplus/shared";
import type { notificationService } from "../services/notifications.ts";
export function notificationController(
  service: ReturnType<typeof notificationService>,
) {
  const list: RequestHandler = async (_, res) => {
    const output = await service.list(res.locals.account.id, res.locals.page);
    res.json(
      notificationsResponse.parse({
        success: true,
        message: "Your notifications",
        ...output,
      }),
    );
  };
  const read: RequestHandler = async (_, res) => {
    const data = await service.read(res.locals.account.id, res.locals.id);
    res.json(
      readResponse.parse({
        success: true,
        message: "Marked as read",
        data,
        meta: {},
      }),
    );
  };
  return { list, read };
}
