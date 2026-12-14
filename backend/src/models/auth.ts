import { Schema, type Connection } from "mongoose";
const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      unique: true,
    },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ["user", "admin"] as const,
      required: true,
      default: "user",
    },
    active: { type: Boolean, default: true, required: true },
  },
  { timestamps: true },
);
const sessionSchema = new Schema(
  {
    _id: { type: String, required: true },
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    refreshHash: { type: String, required: true, select: false, unique: true },
    expiresAt: { type: Date, required: true, expires: 0 },
    revokedAt: { type: Date, default: null },
    rotations: { type: Number, default: 0 },
  },
  { timestamps: true },
);
export function authModels(db: Connection) {
  return {
    User: db.model("User", userSchema),
    Session: db.model("Session", sessionSchema),
  };
}
export type Models = ReturnType<typeof authModels>;
