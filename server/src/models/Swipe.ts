import { Schema, model } from "mongoose";
import { SWIPE_DIRECTIONS } from "@hackrift/shared";

const swipeSchema = new Schema(
  {
    swiperId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    targetId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    direction: { type: String, enum: SWIPE_DIRECTIONS, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

swipeSchema.index({ swiperId: 1, targetId: 1 }, { unique: true }); // one swipe per pair
swipeSchema.index({ targetId: 1, direction: 1 }); // reciprocal-like lookup
swipeSchema.index({ swiperId: 1, createdAt: -1 });

export const Swipe = model("Swipe", swipeSchema);
