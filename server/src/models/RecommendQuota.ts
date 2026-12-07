import { Schema, model } from "mongoose";

/** Atomic daily AI-request counter (one doc per user per SGT day). */
const recommendQuotaSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  day: { type: Date, required: true }, // 00:00 SGT of that day, stored as UTC
  used: { type: Number, default: 0, min: 0 },
  expireAt: { type: Date, required: true },
});
recommendQuotaSchema.index({ userId: 1, day: 1 }, { unique: true });
recommendQuotaSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });

export const RecommendQuota = model("RecommendQuota", recommendQuotaSchema);
