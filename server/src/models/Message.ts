import { Schema, model } from "mongoose";

const messageSchema = new Schema(
  {
    matchId: { type: Schema.Types.ObjectId, ref: "Match", required: true },
    senderId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    body: { type: String, required: true, maxlength: 2000 },
    readAt: Date,
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
messageSchema.index({ matchId: 1, createdAt: -1 }); // conversation pagination
messageSchema.index({ matchId: 1, readAt: 1 });

export const Message = model("Message", messageSchema);
