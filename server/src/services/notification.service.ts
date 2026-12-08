import { Types } from "mongoose";
import type { UnreadNotification, UnreadNotificationsResponse } from "@hackrift/shared";
import { UnreadNotification as Row } from "../models";

/** Remember something for a user who is offline; GET /notifications/unread hands it over once. */
export async function saveNotification(
  userId: string,
  type: UnreadNotification["type"],
  matchId: string,
  message: string,
): Promise<void> {
  await Row.create({
    userId: new Types.ObjectId(userId),
    type,
    matchId: new Types.ObjectId(matchId),
    message,
    read: false,
  });
}

/** Oldest first. Marks what it returns as read, so each notification is shown exactly once. */
export async function takeUnread(userId: string): Promise<UnreadNotificationsResponse> {
  const uid = new Types.ObjectId(userId);
  const rows = await Row.find({ userId: uid, read: false }).sort({ createdAt: 1, _id: 1 }).lean();
  if (rows.length) {
    await Row.updateMany(
      { _id: { $in: rows.map((r) => r._id) }, read: false },
      { $set: { read: true } },
    );
  }
  return {
    notifications: rows.map((r): UnreadNotification => ({
      id: String(r._id),
      type: r.type as UnreadNotification["type"],
      matchId: String(r.matchId),
      message: r.message,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

export const saveLabelChanged = (userId: string, matchId: string, message: string) =>
  saveNotification(userId, "label_changed", matchId, message);
