import { reputationPoints, reputationLimit } from "./reputation.ts";
import { notificationModel } from "../models/notification.ts";
import type { ClientSession, Connection } from "mongoose";
import { assessment, type CheckKind } from "@accessplus/shared";
import { reportModels } from "../models/report.ts";
import { facilityModel } from "../models/facility.ts";
import { verificationModels } from "../models/verification.ts";
import { ApiError } from "../middleware/errors.ts";
import { evaluate, summarize, policy, type Check } from "./intelligence.ts";

// A returning visitor can replace their check with fresh clearance evidence.
// A still-valid clearance cannot count twice.
function mayClear(
  previous: { kind: string; createdAt: Date } | null,
  cutoff?: Date | null,
) {
  return (
    previous?.kind !== "resolve" ||
    previous.createdAt.getTime() <= (cutoff?.getTime() ?? 0) ||
    Date.now() - previous.createdAt.getTime() >=
      policy.resolutionHours * 3600000
  );
}
const missing = () => new ApiError(404, "NOT_FOUND", "Report not found.");
const duplicate = () =>
  new ApiError(409, "CHECK_EXISTS", "You already checked this revision.");
type Change = {
  cause: string;
  report?: string;
  actor?: string;
  revision?: number;
};
export function verificationService(db: Connection, production: boolean) {
  const { Report } = reportModels(db);
  const Facility = facilityModel(db);
  const { Verification, Transition } = verificationModels(db);
  const scope = production ? { demo: false } : {};
  const visible = { ...scope, moderation: { $ne: "hidden" as const } };
  async function reputation(user: string, session: ClientSession) {
    return (
      (await reputationPoints(db, production, user, session)) / reputationLimit
    );
  }
  // The generation write serializes competing observations for the same place.
  async function recalculate(
    id: string,
    change: Change,
    session: ClientSession,
  ) {
    const place = await Facility.findOneAndUpdate(
      { _id: id, ...scope },
      { $inc: { generation: 1 } },
      { session, timestamps: false },
    ).lean();
    if (!place) throw missing();
    const rows = await Report.find({
      facility: id,
      resolvedAt: null,
      ...visible,
    })
      .session(session)
      .lean();
    const votes = await Verification.find({
      report: { $in: rows.map((r) => r._id) },
      current: true,
    })
      .session(session)
      .lean();
    const groups = new Map<string, Check[]>();
    for (const v of votes) {
      const key = String(v.report);
      const group = groups.get(key) ?? [];
      group.push({
        user: String(v.user),
        kind: v.kind,
        at: v.createdAt,
        reputation: v.reputation,
      });
      groups.set(key, group);
    }
    const now = Date.now();
    const results = rows.map((row) =>
      evaluate(
        {
          ...row,
          author: String(row.author),
          photo: !!row.photo,
          reputation: row.reputation ?? 0,
        },
        groups.get(String(row._id)) ?? [],
        now,
      ),
    );
    const writes = rows.flatMap((row, i) => {
      const value = results[i]!;
      const next = assessment.parse({
        ...value,
        verifiedAt: value.verifiedAt?.toISOString() ?? null,
      });
      if (JSON.stringify(row.assessment) === JSON.stringify(next)) return [];
      return [
        {
          updateOne: {
            filter: { _id: row._id },
            update: {
              $set: {
                assessment: next,
                ...(value.resolved ? { resolvedAt: new Date(now) } : {}),
              },
            },
            timestamps: false,
          },
        },
      ];
    });
    if (writes.length)
      await Report.bulkWrite(writes, { session, timestamps: false });
    const resolved = results.some((r) => r.resolved);
    const summary = summarize(results);
    const active = results.some((r) => !r.resolved && r.status !== "stale");
    await Facility.updateOne(
      { _id: id },
      { $set: { ...summary, reviewAt: active ? new Date(now + 60000) : null } },
      { session, timestamps: false },
    );
    if (
      change.cause !== "decay" ||
      summary.status !== place.status ||
      summary.confidence !== place.confidence
    )
      await new Transition({
        ...change,
        demo: place.demo,
        resolved,
        facility: id,
        before: place.status,
        after: summary.status,
        confidence: summary.confidence,
      }).save({ session });
    return resolved;
  }
  async function check(
    id: string,
    user: string,
    kind: CheckKind,
    revision: number,
  ) {
    try {
      await db.transaction(async (session) => {
        const row = await Report.findOne({ _id: id, ...visible })
          .session(session)
          .lean();
        if (!row) throw missing();
        if (String(row.author) === user)
          throw new ApiError(
            403,
            "SELF_CHECK",
            "Only independent visitors can check this report.",
          );
        if (row.revision !== revision || row.resolvedAt)
          throw new ApiError(
            409,
            "CLOSED",
            "This report has changed or closed. Review the latest version.",
          );
        if (kind === "resolve" && row.condition === "Accessible")
          throw new ApiError(
            400,
            "NO_BARRIER",
            "There is no barrier to resolve.",
          );
        const previous = await Verification.findOne({
          report: id,
          user,
          current: true,
        }).session(session);
        if (previous) {
          if (kind !== "resolve" || !mayClear(previous, row.clearanceAfter))
            throw duplicate();
          previous.current = false;
          await previous.save({ session, timestamps: false });
          // Preserve the cutoff even when the person who confirmed the
          // barrier later sees it fixed. Older clearances must not revive.
          if (previous.kind === "verify") {
            await Report.updateOne(
              { _id: id },
              { $max: { clearanceAfter: previous.createdAt } },
              { session, timestamps: false },
            );
          }
        }
        const vote = await new Verification({
          report: id,
          user,
          revision,
          kind,
          reputation: await reputation(user, session),
        }).save({ session });
        if (kind === "verify") {
          await Report.updateOne(
            { _id: id },
            { $max: { clearanceAfter: vote.createdAt } },
            { session, timestamps: false },
          );
        }
        const resolved = await recalculate(
          String(row.facility),
          { cause: kind, report: id, actor: user, revision },
          session,
        );
        const Notification = notificationModel(db);
        await new Notification({
          recipient: row.author,
          report: id,
          verification: vote._id,
          revision,
          demo: row.demo,
          feature: row.feature,
          facilityName: row.facilityName,
          kind:
            kind === "resolve"
              ? resolved
                ? "resolved"
                : "clearance"
              : kind === "verify"
                ? "verified"
                : "disputed",
        }).save({ session });
      });
    } catch (e) {
      if (e instanceof Error && "code" in e && e.code === 11000)
        throw duplicate();
      throw e;
    }
  }
  async function activity(id: string, page: number, user?: string) {
    return db.transaction(async (session) => {
      const row = await Report.findOne({ _id: id, ...visible })
        .session(session)
        .lean();
      if (!row) throw missing();
      const total = await Verification.countDocuments({ report: id }).session(
        session,
      );
      const events = await Verification.find({ report: id })
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * 10)
        .limit(10)
        .session(session)
        .lean();
      const previous = user
        ? await Verification.findOne({ report: id, user, current: true })
            .session(session)
            .lean()
        : null;
      return {
        checked: !!previous,
        canClear:
          !!user &&
          user !== String(row.author) &&
          !row.resolvedAt &&
          row.condition !== "Accessible" &&
          mayClear(previous, row.clearanceAfter),
        assessment: row.assessment,
        revision: row.revision,
        total,
        events: events.map((e) => ({
          id: String(e._id),
          kind: e.kind,
          revision: e.revision,
          at: e.createdAt.toISOString(),
        })),
      };
    });
  }
  async function refresh(backfill = false) {
    if (backfill) {
      const places = await Report.distinct("facility", {
        ...visible,
        assessment: { $exists: false },
      });
      for (const id of places)
        await db.transaction((s) =>
          recalculate(String(id), { cause: "initial" }, s),
        );
    }
    const due = Facility.find({ ...scope, reviewAt: { $lte: new Date() } })
      .select("_id")
      .lean()
      .cursor();
    for await (const place of due)
      await db.transaction((s) =>
        recalculate(String(place._id), { cause: "decay" }, s),
      );
  }
  return { check, recalculate, activity, refresh, reputation, Verification };
}
