import type { ClientSession, Connection } from "mongoose";
import { reportModels } from "../models/report.ts";

// Keep the profile and the reputation snapshot used for new evidence in sync.
export const reputationLimit = 10;
export async function reputationPoints(
  db: Connection,
  production: boolean,
  user: string,
  session?: ClientSession,
) {
  const { Report } = reportModels(db);
  const eligible = await Report.find({
    ...(production ? { demo: false } : {}),
    author: user,
    moderation: { $ne: "hidden" },
    "assessment.confirmations": { $gt: 0 },
    "assessment.disputes": 0,
    "assessment.resolved": false,
  })
    .select("_id")
    .limit(reputationLimit)
    .session(session ?? null)
    .lean();
  return eligible.length;
}
