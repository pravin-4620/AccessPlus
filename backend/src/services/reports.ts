import { authModels } from "../models/auth.ts";
import { verificationService } from "./verification.ts";
import {
  Types,
  type Connection,
  type PipelineStage,
  type ClientSession,
} from "mongoose";
import { report, type NewReport, type ReportEdit } from "@accessplus/shared";
import type { Env } from "../config/env.ts";
import type { FeedQuery } from "../middleware/report.ts";
import { ApiError } from "../middleware/errors.ts";
import { reportModels } from "../models/report.ts";
import { facilities } from "./facilities.ts";
import { evidence, type Photo } from "./evidence.ts";

const conflict = () =>
  new ApiError(
    409,
    "STALE_REVISION",
    "This report changed. Reload it before editing again.",
  );
function validateTime(value?: string) {
  if (value && Date.parse(value) > Date.now() + 60000)
    throw new ApiError(
      400,
      "FUTURE_OBSERVATION",
      "The observation cannot be in the future.",
    );
}
export function reportService(db: Connection, env: Env) {
  const { Report, History } = reportModels(db);
  const production = env.NODE_ENV === "production";
  const scope = {
    moderation: { $ne: "hidden" as const },
    ...(production ? { demo: false } : {}),
  };
  const checks = verificationService(db, production);
  const photos = evidence(env);
  type Row = Awaited<ReturnType<typeof find>>;
  function present(row: Row & { distance?: number }) {
    return report.parse({
      id: String(row._id),
      authorId: String(row.author),
      reporterName: row.reporterName,
      facilityId: String(row.facility),
      facilityName: row.facilityName,
      demo: row.demo,
      feature: row.feature,
      condition: row.condition,
      description: row.description,
      location: row.location,
      observedAt: row.observedAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      photoUrl: row.photo?.url ?? null,
      revision: row.revision,
      assessment: row.assessment,
      distance: row.distance,
    });
  }
  async function publicName(author: string, session: ClientSession) {
    const account = await authModels(db)
      .User.findOne({ _id: author, active: true })
      .select("name")
      .session(session)
      .lean()
      .orFail();
    return account.name;
  }
  async function record(row: Row, session: ClientSession) {
    if (row.revision > 1)
      await checks.Verification.updateMany(
        { report: row._id, current: true },
        { $set: { current: false } },
        { session },
      );
    await checks.recalculate(
      String(row.facility),
      {
        cause: row.revision === 1 ? "created" : "edited",
        report: String(row._id),
        actor: String(row.author),
        revision: row.revision,
      },
      session,
    );
    const snapshot = present(
      await Report.findById(row._id).session(session).lean().orFail(),
    );
    await new History({
      report: row._id,
      revision: row.revision,
      actor: row.author,
      action: row.revision === 1 ? "created" : "edited",
      snapshot,
    }).save({ session });
    return snapshot;
  }
  async function find(id: string) {
    const row = await Report.findOne({ ...scope, _id: id }).lean();
    if (!row) throw new ApiError(404, "NOT_FOUND", "Report not found.");
    return row;
  }
  async function list(query: FeedQuery, author?: string) {
    const { page, limit, condition, feature, facilityId } = query;
    const filter: Record<string, unknown> = { ...scope };
    if (author) filter.author = new Types.ObjectId(author);
    if (facilityId) filter.facility = new Types.ObjectId(facilityId);
    if (condition) filter.condition = condition;
    if (feature) filter.feature = feature;
    const pipeline: PipelineStage[] = [];
    if ("radius" in query)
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
    else
      pipeline.push({ $match: filter }, { $sort: { observedAt: -1, _id: -1 } });
    pipeline.push({
      $facet: {
        rows: [{ $skip: (page - 1) * limit }, { $limit: limit }],
        counts: [{ $count: "total" }],
      },
    });
    const [result] = await Report.aggregate(pipeline);
    const total = result.counts[0]?.total ?? 0;
    return {
      data: result.rows.map(present),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }
  async function create(
    author: string,
    input: NewReport,
    file?: Express.Multer.File,
  ) {
    validateTime(input.observedAt);
    const { facilityId, location, ...fields } = input;
    const facility = await facilities(db, production).detail(facilityId);
    if (
      location.coordinates.some(
        (v, i) => v !== facility.location.coordinates[i],
      )
    )
      throw new ApiError(
        409,
        "LOCATION_CHANGED",
        "Confirm the current facility coordinates.",
      );
    const duplicate = () =>
      new ApiError(
        409,
        "DUPLICATE_REPORT",
        "This report was already submitted. Check your profile.",
      );
    if (await Report.exists({ author, submissionId: input.submissionId }))
      throw duplicate();
    const photo = file ? await photos.upload(file) : null;
    try {
      return await db.transaction(async (session) => {
        const saved = await new Report({
          ...fields,
          reporterName: await publicName(author, session),
          reputation: await checks.reputation(author, session),
          author,
          facility: facility.id,
          facilityName: facility.name,
          demo: facility.demo,
          location,
          photo,
        }).save({ session });
        return record(saved.toObject(), session);
      });
    } catch (error) {
      if (photo) await photos.discard(photo);
      if (error instanceof Error && "code" in error && error.code === 11000)
        throw duplicate();
      throw error;
    }
  }
  async function edit(
    author: string,
    id: string,
    input: ReportEdit,
    file?: Express.Multer.File,
  ) {
    const old = await find(id);
    if (String(old.author) !== author)
      throw new ApiError(
        403,
        "NOT_OWNER",
        "Only the author can edit this report.",
      );
    const { revision, removePhoto, ...changes } = input;
    if (old.resolvedAt)
      throw new ApiError(409, "CLOSED", "Resolved reports are archived.");
    if (old.revision !== revision) throw conflict();
    if (
      (file && removePhoto) ||
      (!file && !removePhoto && !Object.keys(changes).length)
    )
      throw new ApiError(
        400,
        "INVALID_EDIT",
        "Choose one change to the report or photo.",
      );
    validateTime(changes.observedAt);
    const uploaded = file ? await photos.upload(file) : null;
    const update: typeof changes & { photo?: Photo | null } = { ...changes };
    if (uploaded || removePhoto) update.photo = uploaded;
    try {
      const result = await db.transaction(async (session) => {
        const row = await Report.findOneAndUpdate(
          { _id: id, author, revision, resolvedAt: null, ...scope },
          {
            $set: {
              ...update,
              clearanceAfter: null,
              reporterName: await publicName(author, session),
              moderation: "pending",
            },
            $inc: { revision: 1, reviewVersion: 1 },
          },
          { session, returnDocument: "after", runValidators: true },
        ).lean();
        if (!row) throw conflict();
        return record(row, session);
      });
      if (old.photo && (uploaded || removePhoto))
        await photos.discard(old.photo);
      return result;
    } catch (error) {
      if (uploaded) await photos.discard(uploaded);
      throw error;
    }
  }
  return {
    create,
    edit,
    list,
    detail: async (id: string) => present(await find(id)),
  };
}
