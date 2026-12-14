import { Schema, type Connection } from "mongoose";
import { auditActions } from "@accessplus/shared";
const log = new Schema(
  {
    actorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    actor: { type: String, required: true },
    action: { type: String, enum: auditActions, required: true },
    targetId: { type: Schema.Types.ObjectId, required: true },
    target: { type: String, required: true },
    before: { type: String, required: true },
    after: { type: String, required: true },
    reason: { type: String, required: true },
    demo: { type: Boolean, required: true },
  },
  { timestamps: true },
);
log.index({ createdAt: -1, _id: -1 });
log.index({ targetId: 1, createdAt: -1 });
log.index({ actorId: 1, createdAt: -1 });
export const adminLog = (db: Connection) => db.model("AdminLog", log);
