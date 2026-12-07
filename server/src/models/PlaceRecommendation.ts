import { Schema, model } from "mongoose";
import { PLACE_CATEGORIES, RECOMMEND_PROMPT_MAX } from "@hackrift/shared";

const placeCardSchema = new Schema(
  {
    name: { type: String, required: true },
    category: { type: String, enum: PLACE_CATEGORIES, required: true },
    neighborhood: { type: String, required: true },
    priceRange: { type: String, required: true },
    description: { type: String, required: true },
  },
  { _id: false },
);

/** One saved AI date-planner answer: what the user asked and the places the model suggested. */
const placeRecommendationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    prompt: { type: String, required: true, maxlength: RECOMMEND_PROMPT_MAX },
    places: { type: [placeCardSchema], default: [] },
    /** Which model produced it (for debugging quality changes). */
    model: String,
    /** Optional link to a match; kept for backwards compatibility with the earlier per-match design. */
    matchId: { type: Schema.Types.ObjectId, ref: "Match" },
  },
  { timestamps: true },
);
placeRecommendationSchema.index({ userId: 1, createdAt: -1 }); // history, newest first; also covers userId lookups

export const PlaceRecommendation = model("PlaceRecommendation", placeRecommendationSchema);
