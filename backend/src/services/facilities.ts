import { Types } from "mongoose";
import { reportModels } from "../models/report.ts";
import { recordDecision, type Actor } from "./audit.ts";
import type { Connection, PipelineStage } from "mongoose";
import { facility, type FacilityInput } from "@accessplus/shared";
import { facilityModel } from "../models/facility.ts";
import { ApiError } from "../middleware/errors.ts";
import type { Discovery } from "../middleware/discovery.ts";

function present(row: Record<string, unknown> | null) {
  if (!row) throw new ApiError(404, "NOT_FOUND", "Facility not found.");
  return facility.parse({
    id: String(row._id),
    name: row.name,
    address: row.address,
    location: row.location,
    features: row.features,
    category: row.category,
    status: row.status,
    demo: row.demo,
    verifiedAt:
      row.verifiedAt instanceof Date ? row.verifiedAt.toISOString() : null,
    confidence: row.confidence,
    distance: row.distance,
    latestReport: row.latestReport,
  });
}
export function facilities(db: Connection, production: boolean) {
  const Model = facilityModel(db);
  const scope = production ? { demo: false } : {};
  // Join only the paginated places. Never let a closed issue obscure an active barrier.
  const previews: PipelineStage.FacetPipelineStage[] = [
    {
      $lookup: {
        from: reportModels(db).Report.collection.name,
        localField: "_id",
        foreignField: "facility",
        pipeline: [
          { $match: { ...scope, moderation: { $ne: "hidden" } } },
          {
            $set: {
              activeBarrier: {
                $and: [
                  { $eq: [{ $ifNull: ["$resolvedAt", null] }, null] },
                  { $ne: ["$condition", "Accessible"] },
                  { $ne: ["$assessment.status", "stale"] },
                ],
              },
            },
          },
          { $sort: { activeBarrier: -1, createdAt: -1, _id: -1 } },
          { $limit: 1 },
          {
            $project: {
              _id: 0,
              id: { $toString: "$_id" },
              feature: 1,
              condition: 1,
              description: { $substrCP: ["$description", 0, 160] },
              reporterName: 1,
              observedAt: { $dateToString: { date: "$observedAt" } },
              resolvedAt: {
                $dateToString: { date: "$resolvedAt", onNull: null },
              },
              clear: { $ifNull: ["$assessment.clear", 0] },
              stale: {
                $eq: [{ $ifNull: ["$assessment.status", "unknown"] }, "stale"],
              },
            },
          },
        ],
        as: "latestReport",
      },
    },
    { $set: { latestReport: { $first: "$latestReport" } } },
  ];
  async function list(query: Discovery) {
    const { page, limit, q, category, feature, status } = query;
    const filter: Record<string, unknown> = { ...scope };
    if (category) filter.category = category;
    if (feature) filter.features = feature;
    if (status) filter.status = status;
    if (q) {
      const pattern = new RegExp(q.replace(/[^a-zA-Z0-9 ]/g, "\\$&"), "i");
      filter.$or = [{ name: pattern }, { address: pattern }];
    }
    const pipeline: PipelineStage[] = [];
    if ("radius" in query) {
      pipeline.push({
        $geoNear: {
          key: "location",
          near: { type: "Point", coordinates: [query.lng, query.lat] },
          maxDistance: query.radius,
          distanceField: "distance",
          spherical: true,
          query: filter,
        },
      });
    } else {
      if (query.bbox) {
        const [w, s, e, n] = query.bbox;
        filter.location = {
          $geoWithin: {
            $box: [
              [w, s],
              [e, n],
            ],
          },
        };
      }
      pipeline.push(
        { $match: filter },
        { $sort: query.sort === "newest" ? { _id: -1 } : { name: 1, _id: 1 } },
      );
    }
    pipeline.push({
      $facet: {
        rows: [{ $skip: (page - 1) * limit }, { $limit: limit }, ...previews],
        counts: [{ $count: "total" }],
      },
    });
    const [result] = await Model.aggregate(pipeline);
    const total = result.counts[0]?.total ?? 0;
    return {
      data: result.rows.map(present),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }
  async function detail(id: string) {
    const [row] = await Model.aggregate([
      { $match: { ...scope, _id: new Types.ObjectId(id) } },
      ...previews,
    ]);
    return present(row);
  }
  async function save(
    input: Partial<FacilityInput>,
    actor: Actor,
    id?: string,
  ) {
    try {
      return await db.transaction(async (session) => {
        const previous = id
          ? present(
              await Model.findOne({ ...scope, _id: id })
                .session(session)
                .lean(),
            )
          : null;
        const saved = id
          ? await Model.findOneAndUpdate(
              { ...scope, _id: id },
              { $set: input },
              { session, returnDocument: "after", runValidators: true },
            ).lean()
          : (await new Model(input).save({ session })).toObject();
        const result = present(saved);
        const describe = (row: typeof result) =>
          [
            row.name,
            row.address,
            row.category,
            row.location.coordinates.join(", "),
            row.features.join(", "),
          ]
            .filter(Boolean)
            .join(" · ");
        await recordDecision(db, session, actor, {
          action: id ? "facility.edit" : "facility.create",
          targetId: result.id,
          target: result.name,
          before: previous ? describe(previous) : "New facility",
          after: describe(result),
          reason: id ? "Updated facility details" : "Added to directory",
          demo: result.demo,
        });
        return result;
      });
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === 11000)
        throw new ApiError(
          409,
          "DUPLICATE",
          "This facility already exists at this address.",
        );
      throw error;
    }
  }
  return { list, detail, save };
}
