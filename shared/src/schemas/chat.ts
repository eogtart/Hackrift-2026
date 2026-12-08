import { z } from "zod";
import {
  GENDERS,
  MAX_LABEL_LENGTH,
  MAX_MESSAGE_LENGTH,
  MESSAGE_PAGE_DEFAULT,
  MESSAGE_PAGE_MAX,
  MESSAGE_PREVIEW_LENGTH,
  MODES,
  UNIVERSITIES,
  type Gender,
  type Mode,
  type University,
} from "../constants";
import { objectIdSchema } from "./common";
import { photoUrlSchema } from "./profile";

// ---------- inputs ----------
export const sendMessageSchema = z.object({
  matchId: objectIdSchema,
  text: z.string().trim().min(1, "Message cannot be empty").max(MAX_MESSAGE_LENGTH),
  /** Optional client-generated id, echoed back so the sender can reconcile its optimistic message. */
  clientId: z.string().min(1).max(64).optional(),
});
export type SendMessageInput = z.infer<typeof sendMessageSchema>;

export const markAsReadSchema = z.object({ matchId: objectIdSchema });
export type MarkAsReadInput = z.infer<typeof markAsReadSchema>;

export const joinRoomSchema = z.object({ matchId: objectIdSchema });
export type JoinRoomInput = z.infer<typeof joinRoomSchema>;

/** PATCH /matches/:matchId/label */
export const updateMatchLabelSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, "Enter a label")
    .max(MAX_LABEL_LENGTH, `Use at most ${MAX_LABEL_LENGTH} characters`),
});
export type UpdateMatchLabelInput = z.infer<typeof updateMatchLabelSchema>;

export const matchIdParamsSchema = z.object({ matchId: objectIdSchema });

/** `before` is a message id (ObjectId) or an ISO timestamp; messages strictly older than it are returned. */
export const messagesQuerySchema = z.object({
  before: z
    .string()
    .refine(
      (v) => /^[a-f\d]{24}$/i.test(v) || !Number.isNaN(Date.parse(v)),
      "Must be a message id or ISO timestamp",
    )
    .optional(),
  limit: z.coerce.number().int().min(1).max(MESSAGE_PAGE_MAX).default(MESSAGE_PAGE_DEFAULT),
});
export type MessagesQuery = z.infer<typeof messagesQuerySchema>;

// ---------- DTOs ----------
export interface MessageDto {
  id: string;
  matchId: string;
  senderId: string;
  receiverId: string;
  text: string;
  /** ISO timestamp. */
  createdAt: string;
  /** ISO timestamp, null while unread. */
  readAt: string | null;
  clientId?: string;
  /** "system" for notices written by the app (e.g. a chat moving to another mode). Missing means "text". */
  type?: "text" | "system";
}

export interface MatchSummaryDto {
  id: string;
  /** ISO timestamp of the match. */
  createdAt: string;
  /** The mode the chat is in now: set when they match, and changed when they match again in the other mode. */
  mode: Mode;
  /** What this chat is called (shared by both people): "Friend" / "Dating" until renamed. */
  label: string;
  lastMessageAt?: string;
  lastMessagePreview?: string;
  /** Messages sent to the caller in this match that are still unread. */
  unreadCount: number;
  /** The other participant. */
  user: {
    userId: string;
    displayName: string;
    photo?: string;
    gender?: Gender;
    university?: University;
  };
}

/** GET /matches/:matchId/profile: the other person's full profile, as the match sees it. No email, no birth date. */
export interface MatchProfileResponse {
  matchId: string;
  /** The mode the match was made in (immutable), whatever mode either person is in now. */
  matchMode: Mode;
  /** 0-100 values compatibility, or null when either of you has not completed the values interview. */
  compatibilityScore: number | null;
  profile: {
    userId: string;
    displayName: string;
    age: number;
    gender: Gender;
    university: University;
    course?: string;
    yearOfStudy?: number;
    bio?: string;
    interests: string[];
    photos: string[];
  };
}

export interface MatchesResponse {
  matches: MatchSummaryDto[];
}

export interface MessagesPage {
  /** Newest first. */
  messages: MessageDto[];
  /** Pass as `before` to fetch the next (older) page; null when there is nothing older. */
  nextCursor: string | null;
}

/** One-line preview stored on the Match and shown in the chat list. */
export function messagePreview(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > MESSAGE_PREVIEW_LENGTH
    ? `${flat.slice(0, MESSAGE_PREVIEW_LENGTH - 1)}\u2026`
    : flat;
}

// ---------- socket protocol ----------
export type SocketAck<T = Record<string, never>> =
  ({ ok: true } & T) | { ok: false; error: { code: string; message: string; details?: unknown } };

export interface MessagesReadPayload {
  matchId: string;
  /** The user who read the messages. */
  readerId: string;
  messageIds: string[];
  readAt: string;
}

export interface ClientToServerEvents {
  joinRoom: (payload: JoinRoomInput, ack?: (res: SocketAck) => void) => void;
  leaveRoom: (payload: JoinRoomInput, ack?: (res: SocketAck) => void) => void;
  sendMessage: (
    payload: SendMessageInput,
    ack?: (res: SocketAck<{ message: MessageDto }>) => void,
  ) => void;
  markAsRead: (payload: MarkAsReadInput, ack?: (res: SocketAck<{ count: number }>) => void) => void;
}

/** The other person in a new match: just enough to show "It's a match!" and open the chat. */
export const matchPartnerSchema = z.object({
  userId: objectIdSchema,
  displayName: z.string().min(1).max(50),
  photo: photoUrlSchema.optional(),
  gender: z.enum(GENDERS).optional(),
  university: z.enum(UNIVERSITIES).optional(),
});
export type MatchPartner = z.infer<typeof matchPartnerSchema>;

/** Pushed to BOTH people the moment a mutual right swipe creates a match; each gets the OTHER person as `partner`. */
export const newMatchPayloadSchema = z.object({
  matchId: objectIdSchema,
  /** The mode the match was made in. It never changes, even if either person switches mode later. */
  mode: z.enum(MODES),
  partner: matchPartnerSchema,
});
export type NewMatchPayload = z.infer<typeof newMatchPayloadSchema>;

/** DELETE /matches/:matchId: the match and its messages are gone. */
export interface UnmatchResponse {
  ok: true;
  matchId: string;
}

/** Two people who were already matched matched again in another mode: the chat (one per pair) moves to it. */
export const matchUpgradedPayloadSchema = z.object({
  matchId: objectIdSchema,
  mode: z.enum(MODES),
  label: z.string().min(1).max(MAX_LABEL_LENGTH),
  /** The OTHER person, as in newMatch. */
  partner: matchPartnerSchema,
});
export type MatchUpgradedPayload = z.infer<typeof matchUpgradedPayloadSchema>;

/** The other person unmatched you or deleted their account: drop this match (and its chat) from the list. */
export const matchRemovedPayloadSchema = z.object({ matchId: objectIdSchema });
export type MatchRemovedPayload = z.infer<typeof matchRemovedPayloadSchema>;

/** PATCH /matches/:matchId/label: the updated chat, as it appears in the chat list. */
export interface UpdateMatchLabelResponse {
  match: MatchSummaryDto;
}

/** Sent to the other person when someone renames the chat. */
export const labelChangedPayloadSchema = z.object({
  matchId: objectIdSchema,
  label: z.string().min(1).max(MAX_LABEL_LENGTH),
  updatedByName: z.string().min(1).max(50),
});
export type LabelChangedPayload = z.infer<typeof labelChangedPayloadSchema>;

export const UNREAD_NOTIFICATION_TYPES = ["label_changed", "match_upgraded"] as const;
/** Something that happened while the user was offline, shown once on the next launch. */
export interface UnreadNotification {
  id: string;
  type: (typeof UNREAD_NOTIFICATION_TYPES)[number];
  matchId: string;
  message: string;
  createdAt: string;
}
/** GET /notifications/unread. The notifications are marked read by this request. */
export interface UnreadNotificationsResponse {
  notifications: UnreadNotification[];
}

export interface ServerToClientEvents {
  matchUpgraded: (payload: MatchUpgradedPayload) => void;
  labelChanged: (payload: LabelChangedPayload) => void;
  matchRemoved: (payload: MatchRemovedPayload) => void;
  newMatch: (payload: NewMatchPayload) => void;
  newMessage: (message: MessageDto) => void;
  messagesRead: (payload: MessagesReadPayload) => void;
}
