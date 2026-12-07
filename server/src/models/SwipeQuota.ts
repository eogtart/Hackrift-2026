import { Schema, model } from "mongoose";

/** Atomic weekly swipe counter (one doc per user per SGT week). */
const swipeQuotaSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  weekStart: { type: Date, required: true }, // Monday 00:00 SGT, stored as UTC
  used: { type: Number, default: 0, min: 0 },
  expireAt: { type: Date, required: true },
});
swipeQuotaSchema.index({ userId: 1, weekStart: 1 }, { unique: true });
swipeQuotaSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });

export const SwipeQuota = model("SwipeQuota", swipeQuotaSchema);
