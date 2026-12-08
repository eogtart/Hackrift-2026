import {
  messagePreview,
  systemMessageText,
  type DeckCard,
  type Gender,
  type Mode,
  type MatchPartner,
  type MatchSummaryDto,
  type MessageDto,
  type MessagesReadPayload,
} from "@hackrift/shared";

/** Platform-free chat state helpers (unit-tested). Message lists are NEWEST FIRST, as the inverted FlatList wants. */
export type ChatMessage = MessageDto & { status?: "sending" | "failed" };

const newestFirst = (a: ChatMessage, b: ChatMessage) =>
  a.createdAt === b.createdAt ? (a.id < b.id ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1;

/**
 * Inserts or updates one message. A server message replaces the optimistic copy carrying the same clientId, and
 * a message already present (same id) is replaced rather than duplicated: the sender gets the same message via the
 * ack AND the newMessage event, and reconnect refetches overlap with live events.
 */
export function mergeMessage(list: ChatMessage[], incoming: ChatMessage): ChatMessage[] {
  const i = list.findIndex(
    (m) =>
      m.id === incoming.id || (incoming.clientId !== undefined && m.clientId === incoming.clientId),
  );
  const next =
    i >= 0
      ? list.map((m, idx) => (idx === i ? { ...incoming, readAt: incoming.readAt ?? m.readAt } : m))
      : [...list, incoming];
  return next.sort(newestFirst);
}

export const mergeMessages = (list: ChatMessage[], incoming: ChatMessage[]) =>
  incoming.reduce(mergeMessage, list);

/** Applies a `messagesRead` receipt to messages we sent. */
export function markSentRead(
  list: ChatMessage[],
  payload: Pick<MessagesReadPayload, "messageIds" | "readAt">,
): ChatMessage[] {
  const ids = new Set(payload.messageIds);
  return list.map((m) => (ids.has(m.id) && !m.readAt ? { ...m, readAt: payload.readAt } : m));
}

/** Id of the message to show the "Read" label under: my newest message, if the other person has read it. */
export function readIndicatorId(list: ChatMessage[], me: string): string | null {
  const mine = list.find((m) => m.senderId === me && !m.status && m.type !== "system");
  return mine?.readAt ? mine.id : null;
}

/**
 * Applies a live message to the chat list: updates preview/time, moves the match to the top and bumps the unread
 * count when someone else wrote it and that chat is not open. Returns null when the match is not in the list yet
 * (a brand-new match), so the caller can refetch.
 */
export function applyNewMessage(
  matches: MatchSummaryDto[],
  msg: MessageDto,
  me: string,
  openMatchId: string | null,
): MatchSummaryDto[] | null {
  const i = matches.findIndex((m) => m.id === msg.matchId);
  if (i < 0) return null;
  const current = matches[i]!;
  const incomingFromOther = msg.receiverId === me;
  const updated: MatchSummaryDto = {
    ...current,
    lastMessageAt: msg.createdAt,
    lastMessagePreview: messagePreview(
      msg.type === "system" ? systemMessageText(msg.text, current.user.displayName) : msg.text,
    ),
    // a notice written by the app (the chat moved to another mode) is never "unread"
    unreadCount:
      incomingFromOther && msg.type !== "system" && openMatchId !== msg.matchId
        ? current.unreadCount + 1
        : current.unreadCount,
  };
  return [updated, ...matches.filter((_, idx) => idx !== i)];
}

/**
 * Zeroes one chat's unread count. Returns the SAME array when there is nothing to clear: callers store the result in
 * React state, and a fresh array every time would re-render (and re-fire effects) for no change at all.
 */
export function clearUnread(matches: MatchSummaryDto[], matchId: string): MatchSummaryDto[] {
  if (!matches.some((m) => m.id === matchId && m.unreadCount > 0)) return matches;
  return matches.map((m) => (m.id === matchId ? { ...m, unreadCount: 0 } : m));
}

export const totalUnread = (matches: MatchSummaryDto[]) =>
  matches.reduce((n, m) => n + m.unreadCount, 0);

const pad = (n: number) => String(n).padStart(2, "0");
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/** Chat list timestamp: HH:MM today, weekday within the last week, otherwise D/M. Local time. */
export function formatChatTime(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dayDiff = Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000);
  if (dayDiff <= 0) return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (dayDiff < 7) return DAYS[d.getDay()]!;
  return `${d.getDate()}/${d.getMonth() + 1}`;
}

/** Time under a chat bubble, 12-hour with AM/PM, e.g. "8:41 PM". Local time. */
export function formatMessageTime(iso: string): string {
  const d = new Date(iso);
  const h = d.getHours();
  return `${h % 12 === 0 ? 12 : h % 12}:${pad(d.getMinutes())} ${h < 12 ? "AM" : "PM"}`;
}

/** Params of the ChatRoom route. Every way into a chat (match modal, chat list, notification) builds exactly this. */
export interface ChatRoomTarget {
  matchId: string;
  /** The other person's display name (screen title). */
  name: string;
  otherUserId: string;
  /** The other person's first photo, shown in the header. */
  photo?: string;
  /** Picks the default avatar when there is no photo. */
  gender?: Gender;
  /** The mode the match was made in. Missing when opened some other way: see resolveMatchMode. */
  matchMode?: Mode;
}

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/**
 * Reads a match id out of whatever the API handed us: a plain string, or an object that carries it as `matchId`,
 * `id` or `_id` (optionally Mongo's `{ $oid }`). Returns null unless the result is a 24-hex ObjectId string, so a
 * malformed value can never become a route param.
 */
export function toMatchId(value: unknown, depth = 0): string | null {
  if (typeof value === "string") return OBJECT_ID.test(value) ? value : null;
  if (value === null || typeof value !== "object" || depth > 2) return null;
  const o = value as Record<string, unknown>;
  for (const key of ["matchId", "id", "_id", "$oid"]) {
    if (key in o) {
      const id = toMatchId(o[key], depth + 1);
      if (id) return id;
    }
  }
  return null;
}

export const chatTargetFromMatch = (m: MatchSummaryDto): ChatRoomTarget => ({
  matchId: m.id,
  name: m.user.displayName,
  otherUserId: m.user.userId,
  ...(m.user.photo ? { photo: m.user.photo } : {}),
  ...(m.user.gender ? { gender: m.user.gender } : {}),
  matchMode: m.mode,
});

/** Same target from a freshly made match: the other person's card plus the matchId. */
export const chatTargetFromPartner = (
  matchId: string,
  partner: MatchPartner,
  mode?: Mode,
): ChatRoomTarget => ({
  matchId,
  name: partner.displayName,
  otherUserId: partner.userId,
  ...(partner.photo ? { photo: partner.photo } : {}),
  ...(partner.gender ? { gender: partner.gender } : {}),
  ...(mode ? { matchMode: mode } : {}),
});

/** The match modal's view of a swiped deck card. */
export const partnerFromCard = (card: DeckCard): MatchPartner => ({
  userId: card.userId,
  displayName: card.displayName,
  ...(card.photos[0] ? { photo: card.photos[0] } : {}),
  gender: card.gender,
  university: card.university as MatchPartner["university"],
});

/** The match list without `matchId` (the other person deleted their account). Same array when it was not listed. */
export function removeMatch(matches: MatchSummaryDto[], matchId: string): MatchSummaryDto[] {
  return matches.some((m) => m.id === matchId) ? matches.filter((m) => m.id !== matchId) : matches;
}

/**
 * The chat moved to another mode (the two matched again there): same chat, new mode and label, so its badge and colours
 * change in the list and in the open room at once. Same array when the chat is unknown or nothing changes.
 */
export function applyUpgrade(
  matches: MatchSummaryDto[],
  p: { matchId: string; mode: Mode; label: string },
): MatchSummaryDto[] {
  const i = matches.findIndex((m) => m.id === p.matchId);
  if (i < 0 || (matches[i]!.mode === p.mode && matches[i]!.label === p.label)) return matches;
  return matches.map((m, j) => (j === i ? { ...m, mode: p.mode, label: p.label } : m));
}

/** The toast for an upgrade, e.g. "You and Bea are now in Dating Mode!". */
export const upgradeNoticeText = (partnerName: string, mode: Mode): string =>
  `You and ${partnerName} are now in ${mode === "dating" ? "Dating" : "Friends"} Mode!`;
