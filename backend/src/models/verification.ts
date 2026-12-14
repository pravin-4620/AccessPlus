import { Schema, type Connection } from "mongoose";
import { checkKinds, conditions } from "@accessplus/shared";
const ref = (model: string) =>
  ({ type: Schema.Types.ObjectId, ref: model, required: true }) as const;
const verification = new Schema(
  {
    report: ref("AccessibilityReport"),
    user: ref("User"),
    revision: { type: Number, required: true },
    kind: { type: String, enum: checkKinds, required: true },
    reputation: { type: Number, min: 0, max: 1, required: true },
    current: { type: Boolean, required: true, default: true },
  },
  { timestamps: true },
);
verification.index(
  { report: 1, user: 1 },
  { unique: true, partialFilterExpression: { current: true } },
);
verification.index({ user: 1, createdAt: -1, _id: -1 });
verification.index({ report: 1, createdAt: -1, _id: -1 });
const transition = new Schema(
  {
    facility: ref("Facility"),
    report: { type: Schema.Types.ObjectId, ref: "AccessibilityReport" },
    actor: { type: Schema.Types.ObjectId, ref: "User" },
    demo: { type: Boolean, required: true },
    resolved: { type: Boolean, default: false },
    cause: { type: String, required: true },
    before: { type: String, enum: conditions, required: true },
    after: { type: String, enum: conditions, required: true },
    confidence: Number,
    revision: Number,
    algorithm: { type: Number, default: 1 },
  },
  { timestamps: true },
);
transition.index({ facility: 1, createdAt: -1 });
export function verificationModels(db: Connection) {
  return {
    Verification: db.model("Verification", verification),
    Transition: db.model("StatusTransition", transition),
  };
}
