import { Schema, model } from "mongoose";

const placeSchema = new Schema(
  {
    name: { type: String, required: true },
    address: { type: String, required: true },
    category: { type: String, required: true },
    lat: Number,
    lng: Number,
    externalId: String,
    rationale: { type: String, required: true },
  },
  { _id: false },
);

/** Output of the Phase 3 AI place recommender, per match. */
const placeRecommendationSchema = new Schema(
  {
    matchId: { type: Schema.Types.ObjectId, ref: "Match", required: true },
    places: { type: [placeSchema], default: [] },
    area: String,
    budget: { type: String, enum: ["low", "medium", "high"] },
    model: String,
    generatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);
placeRecommendationSchema.index({ matchId: 1, generatedAt: -1 });

export const PlaceRecommendation = model("PlaceRecommendation", placeRecommendationSchema);
