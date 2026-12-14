import type { Connection } from "mongoose";
import { notice } from "@accessplus/shared";
import { notificationModel } from "../models/notification.ts";
import { ApiError } from "../middleware/errors.ts";

export function notificationService(db: Connection, production: boolean) {
  const Notification = notificationModel(db);
  const scope = (recipient: string) => ({
    recipient,
    suppressed: { $ne: true },
    ...(production ? { demo: false } : {}),
  });
  const present = (row: InstanceType<typeof Notification>) =>
    notice.parse({
      id: String(row._id),
      reportId: String(row.report),
      kind: row.kind,
      facilityName: row.facilityName,
      feature: row.feature,
      revision: row.revision,
      read: row.read,
      createdAt: row.createdAt.toISOString(),
    });
  async function list(recipient: string, page: number) {
    const filter = scope(recipient),
      limit = 15;
    const [rows, count, unread] = await Promise.all([
      Notification.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Notification.countDocuments(filter),
      Notification.countDocuments({ ...filter, read: false }),
    ]);
    return {
      data: rows.map(present),
      meta: { page, unread, totalPages: Math.ceil(count / limit) },
    };
  }
  async function read(recipient: string, id: string) {
    const row = await Notification.findOneAndUpdate(
      { ...scope(recipient), _id: id },
      { $set: { read: true } },
      { returnDocument: "after" },
    );
    if (!row) throw new ApiError(404, "NOT_FOUND", "Notification not found.");
    return present(row);
  }
  return { list, read };
}
