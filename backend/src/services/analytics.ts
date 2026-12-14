import type { Connection } from "mongoose";
import { reportModels } from "../models/report.ts";
import { facilityModel } from "../models/facility.ts";
import { authModels } from "../models/auth.ts";
import type { Period } from "../middleware/admin.ts";

export async function analytics(
  db: Connection,
  production: boolean,
  period: Period,
) {
  const { Report } = reportModels(db);
  const Facility = facilityModel(db);
  const { User } = authModels(db);
  const scope = production ? { demo: false } : {};
  const since =
    period === "all"
      ? {}
      : {
          createdAt: { $gte: new Date(Date.now() - Number(period) * 86400000) },
        };
  const visible = { moderation: { $ne: "hidden" } };
  const barriers = { ...visible, condition: { $ne: "Accessible" } };
  const open = {
    ...barriers,
    resolvedAt: null,
    "assessment.status": { $ne: "stale" },
  };
  const count = (filter: Record<string, unknown>) => [
    { $match: filter },
    { $count: "n" },
  ];
  const [[stats], facilities, members] = await Promise.all([
    Report.aggregate([
      { $match: { ...scope, ...since } },
      {
        $facet: {
          total: [{ $count: "n" }],
          demo: count({ demo: true }),
          pending: count({ moderation: { $nin: ["hidden", "approved"] } }),
          hidden: count({ moderation: "hidden" }),
          disputed: count({
            ...visible,
            resolvedAt: null,
            "assessment.status": "disputed",
          }),
          barriers: count(barriers),
          resolved: count({ ...barriers, resolvedAt: { $type: "date" } }),
          stale: count({
            ...barriers,
            resolvedAt: null,
            "assessment.status": "stale",
          }),
          open: count(open),
          features: [
            { $match: open },
            { $group: { _id: "$feature", count: { $sum: 1 } } },
            { $sort: { count: -1, _id: 1 } },
            { $project: { _id: 0, feature: "$_id", count: 1 } },
          ],
          affected: [
            { $match: open },
            { $group: { _id: "$facility" } },
            { $count: "n" },
          ],
          locations: [
            { $match: open },
            { $group: { _id: "$facility", count: { $sum: 1 } } },
            { $sort: { count: -1, _id: 1 } },
            { $limit: 50 },
            {
              $lookup: {
                from: Facility.collection.name,
                localField: "_id",
                foreignField: "_id",
                as: "place",
              },
            },
            { $unwind: "$place" },
            {
              $project: {
                _id: 0,
                id: { $toString: "$_id" },
                name: "$place.name",
                location: "$place.location",
                demo: "$place.demo",
                count: 1,
              },
            },
          ],
        },
      },
    ]),
    Facility.countDocuments(scope),
    User.countDocuments({ active: true }),
  ]);
  const value = (key: string): number => stats[key][0]?.n ?? 0;
  return {
    total: value("total"),
    demo: value("demo"),
    pending: value("pending"),
    hidden: value("hidden"),
    disputed: value("disputed"),
    barriers: value("barriers"),
    resolved: value("resolved"),
    stale: value("stale"),
    open: value("open"),
    affected: value("affected"),
    features: stats.features,
    locations: stats.locations,
    facilities,
    members,
  };
}
