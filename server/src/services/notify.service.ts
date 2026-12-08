import {
  defaultLabelFor,
  upgradeMessageText,
  type MatchPartner,
  type MatchUpgradedPayload,
  type MessageDto,
  type Mode,
} from "@hackrift/shared";
import { Match, Message, Profile } from "../models";
import { toMessageDto } from "./chat.service";
import { saveNotification } from "./notification.service";

import { modeOf } from "../utils/mode";
import { getIo } from "../realtime/registry";
import { matchRoom, userRoom } from "../realtime/rooms";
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

/**
 * Announces a freshly created match to both people: a real-time `newMatch` event to each one's personal room (so the
 * person who was NOT swiping sees it wherever they are in the app), then the "It's a Match!" push for people who are
 * not looking at the app. Each person gets the OTHER person's card. Call only for a match that was just created.
 * Never throws: it runs after the swipe has already succeeded.
 */
export async function announceMatch(
  matchId: string,
  userA: string,
  userB: string,
  mode: Mode,
): Promise<void> {
  const rows = await Profile.find({ userId: { $in: [userA, userB] } })
    .select("userId displayName photos gender university")
    .lean();
  const byId = new Map(rows.map((r) => [String(r.userId), r]));
  const partnerOf = (id: string): MatchPartner => {
    const p = byId.get(id);
    return {
      userId: id,
      displayName: p?.displayName ?? "Someone",
      ...(p?.photos?.[0] ? { photo: p.photos[0] } : {}),
      ...(p?.gender ? { gender: p.gender as MatchPartner["gender"] } : {}),
      ...(p?.university ? { university: p.university as MatchPartner["university"] } : {}),
    };
  };

  const io = getIo();
  io?.to(userRoom(userA)).emit("newMatch", { matchId, mode, partner: partnerOf(userB) });
  io?.to(userRoom(userB)).emit("newMatch", { matchId, mode, partner: partnerOf(userA) });

  const data = { type: "match", matchId, mode } as const;
  const modeName = mode === "friends" ? "Friends" : "Dating";
  const make = (to: string, other: string) => ({
    userId: to,
    payload: {
      title: "It's a Match!",
      body: `You matched with ${partnerOf(other).displayName} in ${modeName} Mode!`,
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
  const [names, match] = await Promise.all([
    displayNames([message.senderId]),
    Match.findById(message.matchId).select("mode").lean(),
  ]);
  await sendPush([
    {
      userId: message.receiverId,
      payload: {
        title: names.get(message.senderId) ?? "New message",
        body: messagePreview(message.text),
        data: { type: "chat", matchId: message.matchId, mode: modeOf(match) },
      },
    },
  ]);
}

const isOnline = (userId: string): boolean =>
  (getIo()?.sockets.adapter.rooms.get(userRoom(userId))?.size ?? 0) > 0;

/**
 * Two people who already have a chat matched again in another mode (the chat has just been moved to it). Writes the
 * notice into that chat as a system message (all earlier messages stay), tells both people live with `matchUpgraded`
 * (each gets the OTHER person's card) plus the message itself, and keeps a notification for anyone offline.
 * Never throws past the caller's catch: the swipe has already succeeded.
 */
export async function announceUpgrade(
  matchId: string,
  swiperId: string,
  otherId: string,
  mode: Mode,
): Promise<void> {
  const label = defaultLabelFor(mode);
  const text = upgradeMessageText(mode);
  const at = new Date();
  const sys = await Message.create({
    matchId,
    senderId: swiperId,
    receiverId: otherId,
    text,
    type: "system",
    readAt: at, // a notice, never "unread"
  });
  await Match.updateOne(
    { _id: matchId },
    {
      $set: {
        lastMessageAt: at,
        lastMessagePreview: `Now in ${mode === "dating" ? "Dating" : "Friends"} Mode`,
      },
    },
  );

  const rows = await Profile.find({ userId: { $in: [swiperId, otherId] } })
    .select("userId displayName photos gender university")
    .lean();
  const byId = new Map(rows.map((r) => [String(r.userId), r]));
  const partnerOf = (id: string): MatchPartner => {
    const p = byId.get(id);
    return {
      userId: id,
      displayName: p?.displayName ?? "Someone",
      ...(p?.photos?.[0] ? { photo: p.photos[0] } : {}),
      ...(p?.gender ? { gender: p.gender as MatchPartner["gender"] } : {}),
      ...(p?.university ? { university: p.university as MatchPartner["university"] } : {}),
    };
  };

  const io = getIo();
  const dto = toMessageDto(sys);
  const modeName = mode === "dating" ? "Dating" : "Friends";
  for (const [to, other] of [
    [swiperId, otherId],
    [otherId, swiperId],
  ] as const) {
    const payload: MatchUpgradedPayload = { matchId, mode, label, partner: partnerOf(other) };
    io?.to(userRoom(to)).emit("matchUpgraded", payload);
    io?.to(userRoom(to)).emit("newMessage", dto);
    if (!isOnline(to)) {
      await saveNotification(
        to,
        "match_upgraded",
        matchId,
        `You and ${partnerOf(other).displayName} are now in ${modeName} Mode!`,
      );
    }
  }
}
