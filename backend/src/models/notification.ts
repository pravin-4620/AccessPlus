import { Schema, type Connection } from "mongoose";
import { noticeKinds, reportFeatures } from "@accessplus/shared";
const schema = new Schema(
  {
    suppressed: { type: Boolean, default: false },
    recipient: { type: Schema.Types.ObjectId, ref: "User", required: true },
    report: {
      type: Schema.Types.ObjectId,
      ref: "AccessibilityReport",
      required: true,
    },
    verification: {
      type: Schema.Types.ObjectId,
      ref: "Verification",
      required: true,
      unique: true,
    },
    facilityName: { type: String, required: true },
    feature: { type: String, enum: reportFeatures, required: true },
    revision: { type: Number, required: true },
    kind: { type: String, enum: noticeKinds, required: true },
    demo: { type: Boolean, required: true },
    read: { type: Boolean, default: false, required: true },
  },
  { timestamps: true },
);
schema.index({ recipient: 1, createdAt: -1, _id: -1 });
schema.index({ recipient: 1, read: 1 });
export const notificationModel = (db: Connection) =>
  db.model("Notification", schema);
