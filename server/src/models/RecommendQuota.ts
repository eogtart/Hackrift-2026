import { Schema, model } from "mongoose";

/** Schema of an atomic per-user daily counter (one doc per user per SGT day). */
export const dailyQuotaSchema = () => {
  const schema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    day: { type: Date, required: true }, // 00:00 SGT of that day, stored as UTC
    used: { type: Number, default: 0, min: 0 },
    expireAt: { type: Date, required: true },
  });
  schema.index({ userId: 1, day: 1 }, { unique: true });
  schema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });
  return schema;
};

/** AI date-planner requests per day. */
export const RecommendQuota = model("RecommendQuota", dailyQuotaSchema());
