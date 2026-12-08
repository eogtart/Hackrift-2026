import { Schema, model } from "mongoose";
import { MODES, SWIPE_DIRECTIONS } from "@hackrift/shared";

const swipeSchema = new Schema(
  {
    swiperId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    targetId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    direction: { type: String, enum: SWIPE_DIRECTIONS, required: true },
    /** The swiper's mode when they swiped. A swipe only counts towards a match made in the same mode. */
    mode: { type: String, enum: MODES, required: true, default: "friends" },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// One swipe per pair PER MODE: a friends-mode pass must not block the same person in dating mode.
swipeSchema.index({ swiperId: 1, targetId: 1, mode: 1 }, { unique: true });
swipeSchema.index({ targetId: 1, direction: 1 }); // reciprocal-like lookup
swipeSchema.index({ swiperId: 1, createdAt: -1 });

export const Swipe = model("Swipe", swipeSchema);
