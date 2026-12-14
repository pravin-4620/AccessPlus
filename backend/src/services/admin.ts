import type { Connection } from "mongoose";
import {
  adminReport,
  type AccessInput,
  type ModerationInput,
} from "@accessplus/shared";
import { reportModels } from "../models/report.ts";
import { authModels } from "../models/auth.ts";
import { adminLog } from "../models/admin.ts";
import { notificationModel } from "../models/notification.ts";
import { ApiError } from "../middleware/errors.ts";
import type { Queue, Search, Period } from "../middleware/admin.ts";
import { recordDecision, type Actor } from "./audit.ts";
import { verificationService } from "./verification.ts";
import { analytics } from "./analytics.ts";

const missing = () => new ApiError(404, "NOT_FOUND", "Record not found.");
const conflict = () =>
  new ApiError(
    409,
    "REVIEW_CHANGED",
    "This record changed. Refresh and review it again.",
  );
const pattern = (text: string) =>
  new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
const meta = (page: number, total: number, limit = 12) => ({
  page,
  total,
  limit,
  totalPages: Math.ceil(total / limit),
});
export function adminService(db: Connection, production: boolean) {
  const { User, Session } = authModels(db);
  const { Report, History } = reportModels(db);
  const Notification = notificationModel(db);
  const Log = adminLog(db);
  const checks = verificationService(db, production);
  const scope = production ? { demo: false } : {};

  async function users({ q, page }: Search) {
    const match = q
      ? { $or: [{ name: pattern(q) }, { email: pattern(q) }] }
      : {};
    const [rows, count] = await Promise.all([
      User.find(match)
        .select("name email active role")
        .sort({ _id: -1 })
        .skip((page - 1) * 20)
        .limit(20)
        .lean(),
      User.countDocuments(match),
    ]);
    return {
      users: rows.map((row) => ({ ...row, id: String(row._id) })),
      page,
      totalPages: Math.max(1, Math.ceil(count / 20)),
    };
  }
  async function access(actor: Actor, id: string, input: AccessInput) {
    return db.transaction(async (session) => {
      const target = await User.findById(id).session(session);
      if (!target) throw missing();
      if (actor.id === String(target._id) || target.role === "admin")
        throw new ApiError(
          403,
          "PROTECTED",
          "Administrator accounts are protected.",
        );
      if (target.active === input.active) throw conflict();
      target.active = input.active;
      await target.save({ session });
      if (!input.active)
        await Session.updateMany(
          { user: id, revokedAt: null },
          { $set: { revokedAt: new Date() } },
          { session },
        );
      await recordDecision(db, session, actor, {
        target: target.name,
        targetId: id,
        action: input.active ? "user.reinstate" : "user.suspend",
        before: input.active ? "Suspended" : "Active",
        after: input.active ? "Active" : "Suspended",
        reason: input.reason,
        demo: false,
      });
      return { id, active: target.active };
    });
  }
  async function queue({ q, state, page }: Queue) {
    const filter: Record<string, unknown> = { ...scope };
    if (q)
      filter.$or = [
        { facilityName: pattern(q) },
        { description: pattern(q) },
        { feature: pattern(q) },
      ];
    if (state === "pending")
      filter.moderation = { $nin: ["approved", "hidden"] };
    else if (state === "disputed")
      Object.assign(filter, {
        moderation: { $ne: "hidden" },
        "assessment.status": "disputed",
        resolvedAt: null,
      });
    else if (state !== "all") filter.moderation = state;
    const [rows, total] = await Promise.all([
      Report.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * 12)
        .limit(12)
        .lean(),
      Report.countDocuments(filter),
    ]);
    return {
      data: rows.map((r) =>
        adminReport.parse({
          feature: r.feature,
          condition: r.condition,
          description: r.description,
          location: r.location,
          assessment: r.assessment,
          facilityName: r.facilityName,
          demo: r.demo,
          revision: r.revision,
          id: String(r._id),
          authorId: String(r.author),
          reporterName: r.reporterName,
          facilityId: String(r.facility),
          photoUrl: r.photo?.url ?? null,
          observedAt: r.observedAt.toISOString(),
          createdAt: r.createdAt.toISOString(),
          updatedAt: r.updatedAt.toISOString(),
          state: r.moderation ?? "pending",
          version: r.reviewVersion ?? 0,
        }),
      ),
      meta: meta(page, total),
    };
  }
  async function moderate(actor: Actor, id: string, input: ModerationInput) {
    return db.transaction(async (session) => {
      const report = await Report.findOne({ _id: id, ...scope }).session(
        session,
      );
      if (!report) throw missing();
      const previous = report.moderation;
      if (
        previous === input.state ||
        report.revision !== input.revision ||
        report.reviewVersion !== input.version
      )
        throw conflict();
      const hidden = input.state === "hidden";
      report.moderation = input.state;
      report.reviewVersion += 1;
      await report.save({ session, timestamps: false });
      if (hidden || previous === "hidden") {
        await History.updateMany(
          { report: id },
          { $set: { suppressed: hidden } },
          { session, timestamps: false },
        );
        await Notification.updateMany(
          { report: id },
          { $set: { suppressed: hidden } },
          { session, timestamps: false },
        );
      }
      await checks.recalculate(
        String(report.facility),
        {
          cause: hidden
            ? "hidden"
            : previous === "hidden"
              ? "restored"
              : "approved",
          actor: actor.id,
          report: id,
          revision: report.revision,
        },
        session,
      );
      await recordDecision(db, session, actor, {
        action: hidden
          ? "report.hide"
          : previous === "hidden"
            ? "report.restore"
            : "report.approve",
        targetId: id,
        target:
          report.facilityName +
          " · " +
          report.feature +
          " · Rev " +
          report.revision,
        before: previous,
        after: input.state,
        reason: input.reason,
        demo: report.demo,
      });
      return { id, state: report.moderation, version: report.reviewVersion };
    });
  }
  async function logs({ q, page }: Search) {
    const filter = q
      ? {
          ...scope,
          $or: [
            { actor: pattern(q) },
            { target: pattern(q) },
            { action: pattern(q) },
            { reason: pattern(q) },
            ...(/^[a-f\d]{24}$/i.test(q)
              ? [{ targetId: q }, { actorId: q }]
              : []),
          ],
        }
      : scope;
    const [rows, total] = await Promise.all([
      Log.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * 12)
        .limit(12)
        .lean(),
      Log.countDocuments(filter),
    ]);
    return {
      data: rows.map((row) => ({
        ...row,
        id: String(row._id),
        actorId: String(row.actorId),
        targetId: String(row.targetId),
        at: row.createdAt.toISOString(),
      })),
      meta: meta(page, total),
    };
  }
  return {
    users,
    access,
    queue,
    moderate,
    logs,
    overview: (period: Period) => analytics(db, production, period),
  };
}
