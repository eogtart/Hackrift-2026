import { Schema, model } from "mongoose";
import { MATCH_STATUSES, MAX_LABEL_LENGTH, MODES } from "@hackrift/shared";

const matchSchema = new Schema(
  {
    userIds: {
      type: [{ type: Schema.Types.ObjectId, ref: "User" }],
      validate: (v: unknown[]) => v.length === 2,
      required: true,
    },
    /** Sorted "<idA>_<idB>". Unique together with `mode`: a pair has at most one match per mode. */
    pairKey: { type: String, required: true },
    status: { type: String, enum: MATCH_STATUSES, default: "active" },
    /** The mode both people were in when they matched. Immutable: switching mode later never changes it. */
    mode: { type: String, enum: MODES, required: true, default: "friends", immutable: true },
    /** What the chat is called. Unset on matches from before labels: read it through labelOf(). */
    label: { type: String, trim: true, maxlength: MAX_LABEL_LENGTH },
    compatibilityScore: { type: Number, min: 0, max: 1 },
    unmatchedBy: { type: Schema.Types.ObjectId, ref: "User" },
    lastMessageAt: Date,
    /** One-line preview of the latest message, shown in the chat list. */
    lastMessagePreview: { type: String, maxlength: 140 },
  },
  { timestamps: true },
);
matchSchema.index({ pairKey: 1, mode: 1 }, { unique: true }); // one match per pair PER MODE
matchSchema.index({ userIds: 1, status: 1, lastMessageAt: -1 });

export const Match = model("Match", matchSchema);
