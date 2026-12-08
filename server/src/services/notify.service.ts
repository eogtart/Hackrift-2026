import type { MessageDto } from "@hackrift/shared";
import { Profile } from "../models";
import { getIo } from "../realtime/registry";
import { matchRoom } from "../realtime/rooms";
import { sendPush } from "./pushService";

const PREVIEW_MAX = 100;

export const messagePreview = (text: string): string => {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > PREVIEW_MAX ? `${flat.slice(0, PREVIEW_MAX - 1)}\u2026` : flat;
};

async function displayNames(userIds: string[]): Promise<Map<string, string>> {
  const rows = await Profile.find({ userId: { $in: userIds } })
    .select("userId displayName")
    .lean();
  return new Map(rows.map((r) => [String(r.userId), r.displayName]));
}

/** "It's a Match!" to both people. Call only for a match that was just created. */
export async function notifyMatch(matchId: string, userA: string, userB: string): Promise<void> {
  const names = await displayNames([userA, userB]);
  const data = { type: "match", matchId } as const;
  const make = (to: string, other: string) => ({
    userId: to,
    payload: {
      title: "It's a Match!",
      body: `You and ${names.get(other) ?? "someone"} liked each other.`,
      data,
    },
  });
  await sendPush([make(userA, userB), make(userB, userA)]);
}

/**
 * Pushes a new chat message to the receiver, but only if they are NOT currently inside the chat room (a socket of
 * theirs joined to room:<matchId>). Someone looking at the conversation already gets it live over the socket.
 */
export async function notifyChatMessage(message: MessageDto): Promise<void> {
  const inRoom = await getIo()
    ?.in(matchRoom(message.matchId))
    .fetchSockets()
    .then((sockets) => sockets.some((s) => s.data.userId === message.receiverId));
  if (inRoom) return;
  const names = await displayNames([message.senderId]);
  await sendPush([
    {
      userId: message.receiverId,
      payload: {
        title: names.get(message.senderId) ?? "New message",
        body: messagePreview(message.text),
        data: { type: "chat", matchId: message.matchId },
      },
    },
  ]);
}
