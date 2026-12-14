import type { Connection } from "mongoose";
import { z } from "zod";
import { adminLog } from "../models/admin.ts";
import { authModels } from "../models/auth.ts";

// CLI only. A fixed log ID makes simultaneous setup attempts mutually exclusive.
const setupId = "000000000000000000000009";
export async function firstAdmin(db: Connection, input: string) {
  const email = z.email().safeParse(input.trim().toLowerCase());
  if (!email.success) return "invalid";
  const { User, Session } = authModels(db);
  const Log = adminLog(db);
  await Log.init();
  return db.transaction(async (session) => {
    if (
      (await User.exists({ role: "admin" }).session(session)) ||
      (await Log.exists({ _id: setupId }).session(session))
    )
      return "exists";
    const user = await User.findOneAndUpdate(
      { email: email.data, role: "user", active: true },
      { $set: { role: "admin" } },
      { session },
    );
    if (!user) return "missing";
    await Session.updateMany(
      { user: user._id, revokedAt: null },
      { $set: { revokedAt: new Date() } },
      { session },
    );
    await new Log({
      _id: setupId,
      actorId: setupId,
      actor: "Local development setup",
      targetId: user._id,
      target: user.name,
      action: "user.bootstrap",
      before: "Member",
      after: "Administrator",
      reason: "First local administrator configured from the terminal.",
      demo: true,
    }).save({ session });
    return "created";
  });
}
