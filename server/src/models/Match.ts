import { Schema, model } from "mongoose";
import { MATCH_STATUSES } from "@hackrift/shared";

const matchSchema = new Schema(
  {
    userIds: {
      type: [{ type: Schema.Types.ObjectId, ref: "User" }],
      validate: (v: unknown[]) => v.length === 2,
      required: true,
    },
    /** Sorted "<idA>_<idB>" so a pair can match only once. */
    pairKey: { type: String, required: true, unique: true },
    status: { type: String, enum: MATCH_STATUSES, default: "active" },
    compatibilityScore: { type: Number, min: 0, max: 1 },
    unmatchedBy: { type: Schema.Types.ObjectId, ref: "User" },
    lastMessageAt: Date,
    /** One-line preview of the latest message, shown in the chat list. */
    lastMessagePreview: { type: String, maxlength: 140 },
  },
  { timestamps: true },
);
matchSchema.index({ userIds: 1, status: 1, lastMessageAt: -1 });

export const Match = model("Match", matchSchema);
