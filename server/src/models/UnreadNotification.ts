import { Schema, model } from "mongoose";
import { UNREAD_NOTIFICATION_TYPES } from "@hackrift/shared";

/** Something the user missed while offline (no live socket): shown once, then marked read by GET /notifications/unread. */
const unreadNotificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, enum: UNREAD_NOTIFICATION_TYPES, required: true },
    matchId: { type: Schema.Types.ObjectId, ref: "Match", required: true },
    message: { type: String, required: true, maxlength: 200 },
    read: { type: Boolean, default: false },
  },
  { timestamps: true },
);
unreadNotificationSchema.index({ userId: 1, read: 1, createdAt: 1 });

export const UnreadNotification = model("UnreadNotification", unreadNotificationSchema);
