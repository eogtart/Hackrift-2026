import { Schema, model } from "mongoose";

const dimensionSchema = new Schema(
  {
    dimension: { type: String, required: true },
    score: { type: Number, required: true, min: 0, max: 1 },
    confidence: { type: Number, required: true, min: 0, max: 1 },
  },
  { _id: false },
);

const turnSchema = new Schema(
  {
    role: { type: String, enum: ["assistant", "user"], required: true },
    content: { type: String, required: true },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

/** Output of the Phase 2 AI values interview. */
const valuesProfileSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    status: {
      type: String,
      enum: ["not_started", "in_progress", "completed"],
      default: "not_started",
    },
    transcript: { type: [turnSchema], default: [] },
    dimensions: { type: [dimensionSchema], default: [] },
    summary: String,
    embedding: { type: [Number], select: false },
    interviewVersion: { type: String },
    completedAt: Date,
  },
  { timestamps: true },
);
valuesProfileSchema.index({ status: 1 });

export const ValuesProfile = model("ValuesProfile", valuesProfileSchema);
