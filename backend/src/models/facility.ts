import { Schema, type Connection } from "mongoose";
import {
  categories,
  conditions,
  features,
  facilityInput,
} from "@accessplus/shared";
const schema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    address: { type: String, required: true, trim: true, maxlength: 250 },
    category: { type: String, enum: categories, required: true, index: true },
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
    features: [{ type: String, enum: features }],
    status: { type: String, enum: conditions, default: "unknown", index: true },
    verifiedAt: { type: Date, default: null },
    reviewAt: { type: Date, index: true },
    generation: { type: Number, default: 0 },
    confidence: { type: Number, min: 0, max: 100, default: null },
    demo: { type: Boolean, default: false },
  },
  { timestamps: true },
);
schema.index({ location: "2dsphere" });
schema.index({ name: 1, address: 1 }, { unique: true });
schema.index({ features: 1 });
export const facilityModel = (db: Connection) => db.model("Facility", schema);
