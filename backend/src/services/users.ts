import { Types, type Connection, type PipelineStage } from "mongoose";
import {
  account,
  checkKinds,
  type ActivityFilter,
  type Contribution,
} from "@accessplus/shared";
import { authModels } from "../models/auth.ts";
import { reportModels } from "../models/report.ts";
import { verificationModels } from "../models/verification.ts";
import { ApiError } from "../middleware/errors.ts";
import { reputationPoints } from "./reputation.ts";

const missing = () => new ApiError(404, "NOT_FOUND", "Account unavailable.");
const pageSize = 10;
type Totals = { _id: Contribution["kind"]; count: number };
type ActivityPage = {
  rows: Contribution[];
  totals: Totals[];
  places: { count: number }[];
  matching: { count: number }[];
};

export function userService(db: Connection, production: boolean) {
  const { User } = authModels(db);
  const { History, Report } = reportModels(db);
  const { Verification } = verificationModels(db);

  async function rename(id: string, name: string) {
    const user = await User.findOneAndUpdate(
      { _id: id, active: true },
      { $set: { name } },
      { returnDocument: "after", runValidators: true },
    );
    if (!user) throw missing();
    return account.parse({
      id,
      name: user.name,
      email: user.email,
      role: user.role,
    });
  }

  async function contributions(
    id: string,
    { filter, page }: { filter: ActivityFilter; page: number },
  ) {
    const actor = new Types.ObjectId(id);
    const scope = {
      suppressed: { $ne: true },
      ...(production ? { "snapshot.demo": false } : {}),
    };
    const match =
      filter === "checks"
        ? { kind: { $in: checkKinds } }
        : filter === "resolved"
          ? { kind: "resolved" }
          : {};
    // Use the snapshot at check time so a later edit cannot rewrite a visitor's activity.
    const snapshot = {
      report: 1,
      revision: 1,
      at: "$createdAt",
      facility: "$snapshot.facilityId",
      facilityName: "$snapshot.facilityName",
      feature: "$snapshot.feature",
      condition: "$snapshot.condition",
      demo: "$snapshot.demo",
    };
    const pipeline: PipelineStage[] = [
      { $match: { actor, ...scope } },
      { $project: { ...snapshot, kind: "$action" } },
      {
        $unionWith: {
          coll: Verification.collection.name,
          pipeline: [
            { $match: { user: actor } },
            {
              $lookup: {
                from: History.collection.name,
                localField: "report",
                foreignField: "report",
                let: { rev: "$revision" },
                pipeline: [
                  {
                    $match: {
                      ...scope,
                      $expr: { $eq: ["$revision", "$$rev"] },
                    },
                  },
                  { $project: { snapshot: 1 } },
                ],
                as: "entry",
              },
            },
            { $unwind: "$entry" },
            { $set: { snapshot: "$entry.snapshot" } },
            { $project: { ...snapshot, kind: 1 } },
          ],
        },
      },
      {
        $unionWith: {
          coll: Report.collection.name,
          pipeline: [
            {
              $match: {
                author: actor,
                moderation: { $ne: "hidden" },
                resolvedAt: { $type: "date" },
                ...(production ? { demo: false } : {}),
              },
            },
            {
              $project: {
                report: "$_id",
                revision: 1,
                at: "$resolvedAt",
                facility: { $toString: "$facility" },
                facilityName: 1,
                feature: 1,
                condition: 1,
                demo: 1,
                kind: { $literal: "resolved" },
              },
            },
          ],
        },
      },
      {
        $facet: {
          totals: [{ $group: { _id: "$kind", count: { $sum: 1 } } }],
          places: [{ $group: { _id: "$facility" } }, { $count: "count" }],
          matching: [{ $match: match }, { $count: "count" }],
          rows: [
            { $match: match },
            { $sort: { at: -1, _id: -1, kind: 1 } },
            { $skip: (page - 1) * pageSize },
            { $limit: pageSize },
            {
              $project: {
                _id: 0,
                id: { $toString: "$_id" },
                reportId: { $toString: "$report" },
                at: { $dateToString: { date: "$at" } },
                revision: 1,
                kind: 1,
                feature: 1,
                condition: 1,
                facilityName: 1,
                demo: 1,
              },
            },
          ],
        },
      },
    ];
    const [user, reputation, [result]] = await Promise.all([
      User.findOne({ _id: actor, active: true }).select("createdAt").lean(),
      reputationPoints(db, production, id),
      History.aggregate<ActivityPage>(pipeline),
    ]);
    if (!user) throw missing();
    if (!result) throw new Error("Missing contribution summary");
    const count = (kind: Contribution["kind"]) =>
      result.totals.find((row) => row._id === kind)?.count ?? 0;
    const total = result.matching[0]?.count ?? 0;
    const impact = {
      joinedAt: user.createdAt.toISOString(),
      reports: count("created"),
      edits: count("edited"),
      checks: count("verify") + count("dispute") + count("resolve"),
      confirmations: count("verify"),
      disputes: count("dispute"),
      clearances: count("resolve"),
      resolved: count("resolved"),
      places: result.places[0]?.count ?? 0,
      reputation,
    };
    return {
      data: { impact, activity: result.rows },
      meta: { page, total, totalPages: Math.ceil(total / pageSize) },
    };
  }
  return { rename, contributions };
}
