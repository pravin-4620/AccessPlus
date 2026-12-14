import { Schema, type Connection } from "mongoose";
import {
  observations,
  reviewStates,
  reportFeatures,
  facilityInput,
} from "@accessplus/shared";
const reportSchema = new Schema(
  {
    author: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },
    facility: {
      type: Schema.Types.ObjectId,
      ref: "Facility",
      required: true,
      immutable: true,
    },
    reporterName: { type: String, trim: true, maxlength: 80, default: null },
    facilityName: { type: String, required: true },
    demo: { type: Boolean, required: true },
    resolvedAt: { type: Date, default: null },
    clearanceAfter: { type: Date, default: null },
    reputation: { type: Number, min: 0, max: 1, default: 0 },
    assessment: Schema.Types.Mixed,
    moderation: { type: String, enum: reviewStates, default: "pending" },
    reviewVersion: { type: Number, default: 0, min: 0 },
    submissionId: { type: String, required: true, immutable: true },
    feature: { type: String, enum: reportFeatures, required: true },
    condition: { type: String, enum: observations, required: true },
    description: {
      type: String,
      required: true,
      minlength: 10,
      maxlength: 1500,
    },
    observedAt: { type: Date, required: true },
    location: {
      type: { type: String, enum: ["Point"], required: true },
      coordinates: {
        type: [Number],
        required: true,
        validate: (coordinates: number[]) =>
          facilityInput.shape.location.safeParse({ type: "Point", coordinates })
            .success,
      },
    },
    photo: {
      type: new Schema(
        {
          publicId: { type: String, required: true },
          url: { type: String, required: true },
        },
        { _id: false },
      ),
      default: null,
    },
    revision: { type: Number, required: true, default: 1 },
  },
  { timestamps: true },
);
reportSchema.index({ moderation: 1, createdAt: -1 });
reportSchema.index({ facility: 1, resolvedAt: 1 });
reportSchema.index({ location: "2dsphere" });
reportSchema.index({ author: 1, submissionId: 1 }, { unique: true });
reportSchema.index({ author: 1, observedAt: -1 });
reportSchema.index({ facility: 1, observedAt: -1 });
reportSchema.index({ observedAt: -1 });
const historySchema = new Schema(
  {
    report: {
      type: Schema.Types.ObjectId,
      ref: "AccessibilityReport",
      required: true,
    },
    actor: { type: Schema.Types.ObjectId, ref: "User", required: true },
    action: { type: String, enum: ["created", "edited"], required: true },
    revision: { type: Number, required: true },
    suppressed: { type: Boolean, default: false },
    snapshot: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true },
);
historySchema.index({ actor: 1, createdAt: -1, _id: -1 });
reportSchema.index({ author: 1, resolvedAt: -1 });
historySchema.index({ report: 1, revision: 1 }, { unique: true });
export function reportModels(db: Connection) {
  return {
    Report: db.model("AccessibilityReport", reportSchema),
    History: db.model("ReportHistory", historySchema),
  };
}
