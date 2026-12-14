import type { Connection, ClientSession } from "mongoose";
import type { Account, auditActions } from "@accessplus/shared";
import { adminLog } from "../models/admin.ts";
export type Actor = Pick<Account, "id" | "name">;
type Decision = {
  action: (typeof auditActions)[number];
  targetId: string;
  target: string;
  before: string;
  after: string;
  reason: string;
  demo: boolean;
};
export async function recordDecision(
  db: Connection,
  session: ClientSession,
  actor: Actor,
  decision: Decision,
) {
  const Log = adminLog(db);
  await new Log({ ...decision, actorId: actor.id, actor: actor.name }).save({
    session,
  });
}
