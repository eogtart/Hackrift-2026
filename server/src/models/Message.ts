import { Schema, model } from "mongoose";
import { MAX_MESSAGE_LENGTH, MESSAGE_TYPES } from "@hackrift/shared";

const messageSchema = new Schema(
  {
    matchId: { type: Schema.Types.ObjectId, ref: "Match", required: true },
    senderId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    receiverId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    text: { type: String, required: true, maxlength: MAX_MESSAGE_LENGTH },
    /** "system": a notice written by the app (e.g. the chat moved to Dating Mode), not by either person. */
    type: { type: String, enum: MESSAGE_TYPES, default: "text" },
    /** Set when the receiver has read it; null/absent while unread. */
    readAt: Date,
  },
  { timestamps: true }, // createdAt + updatedAt
);
messageSchema.index({ matchId: 1, createdAt: -1 }); // conversation pagination
messageSchema.index({ matchId: 1, readAt: 1 });
messageSchema.index({ receiverId: 1, readAt: 1 }); // unread counts for the match list

export const Message = model("Message", messageSchema);
