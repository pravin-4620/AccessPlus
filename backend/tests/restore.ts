import { notificationModel } from "../src/models/notification.ts";
import type { Connection, Types } from "mongoose";
import { facilityModel } from "../src/models/facility.ts";
import { verificationModels } from "../src/models/verification.ts";
import { reportModels } from "../src/models/report.ts";
export async function preserveDemo(db: Connection) {
  if (db.name !== "accessplus_test") throw new Error("Test database required");
  const Facility = facilityModel(db);
  const { Verification, Transition } = verificationModels(db);
  const { Report } = reportModels(db);
  const place = await Facility.findOne({
    _id: "aa0400000000000000000000",
    demo: true,
  })
    .lean()
    .orFail();
  const { status, confidence, verifiedAt, generation } = place;
  return async (actors: Types.ObjectId[]) => {
    const ids = (
      await Report.find({ author: { $in: actors } })
        .select("_id")
        .lean()
    ).map((r) => r._id);
    await notificationModel(db).deleteMany({ report: { $in: ids } });
    await Verification.deleteMany({ report: { $in: ids } });
    await Transition.deleteMany({ report: { $in: ids } });
    await Facility.updateOne(
      { _id: place._id },
      {
        $set: {
          status,
          confidence,
          verifiedAt,
          generation,
          reviewAt: place.reviewAt ?? null,
        },
      },
      { timestamps: false },
    );
  };
}
