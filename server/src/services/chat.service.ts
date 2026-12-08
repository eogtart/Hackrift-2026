import { Types } from "mongoose";
import {
  ageFromBirthDate,
  labelOf,
  type UpdateMatchLabelResponse,
  compatibilityScore,
  messagePreview,
  type MatchProfileResponse,
  type UnmatchResponse,
  type MatchSummaryDto,
  type MessageDto,
  type MessagesPage,
  type MessagesQuery,
  type SendMessageInput,
} from "@hackrift/shared";
import { Match, Message, Profile, Swipe, ValuesProfile } from "../models";
import { AppError } from "../utils/errors";
import { modeOf } from "../utils/mode";
import { now } from "../utils/clock";
import { readTraits } from "./interview.service";

type MatchDoc = {
  _id: Types.ObjectId;
  userIds: Types.ObjectId[];
  mode?: string | null;
  label?: string | null;
};

const otherParticipant = (match: MatchDoc, userId: string): Types.ObjectId =>
  match.userIds.find((id) => String(id) !== userId)!;

/**
 * Membership + active check used by REST and sockets. Non-members and unmatched pairs both get 404, so
 * match ids cannot be probed to learn which ones exist.
 */
export async function requireActiveMatch(matchId: string, userId: string) {
  const match = await Match.findOne({
    _id: matchId,
    userIds: new Types.ObjectId(userId),
    status: "active",
  }).lean();
  if (!match) throw AppError.notFound("Match not found");
  return match;
}

interface MessageRow {
  _id: Types.ObjectId;
  matchId: Types.ObjectId;
  senderId: Types.ObjectId;
  receiverId: Types.ObjectId;
  text: string;
  type?: string | null;
  createdAt: Date;
  readAt?: Date | null;
}

export const toMessageDto = (m: MessageRow, clientId?: string): MessageDto => ({
  id: String(m._id),
  matchId: String(m.matchId),
  senderId: String(m.senderId),
  receiverId: String(m.receiverId),
  text: m.text,
  createdAt: m.createdAt.toISOString(),
  readAt: m.readAt ? m.readAt.toISOString() : null,
  ...(m.type === "system" ? { type: "system" as const } : {}),
  ...(clientId ? { clientId } : {}),
});

/** Active matches, newest activity first (lastMessageAt, falling back to the match date). */
export async function listMatches(
  userId: string,
  onlyMatchId?: string,
): Promise<MatchSummaryDto[]> {
  const uid = new Types.ObjectId(userId);
  const matches = await Match.aggregate<
    MatchDoc & { createdAt: Date; lastMessageAt?: Date; lastMessagePreview?: string }
  >([
    {
      $match: {
        userIds: uid,
        status: "active",
        ...(onlyMatchId ? { _id: new Types.ObjectId(onlyMatchId) } : {}),
      },
    },
    { $addFields: { sortAt: { $ifNull: ["$lastMessageAt", "$createdAt"] } } },
    { $sort: { sortAt: -1, _id: -1 } },
  ]);
  if (!matches.length) return [];

  const [profiles, unread] = await Promise.all([
    Profile.find({ userId: { $in: matches.map((m) => otherParticipant(m, userId)) } })
      .select("userId displayName photos gender university")
      .lean(),
    Message.aggregate<{ _id: Types.ObjectId; n: number }>([
      { $match: { receiverId: uid, readAt: null, matchId: { $in: matches.map((m) => m._id) } } },
      { $group: { _id: "$matchId", n: { $sum: 1 } } },
    ]),
  ]);
  const profileByUser = new Map(profiles.map((p) => [String(p.userId), p]));
  const unreadByMatch = new Map(unread.map((u) => [String(u._id), u.n]));

  return matches.map((m) => {
    const otherId = String(otherParticipant(m, userId));
    const p = profileByUser.get(otherId);
    return {
      id: String(m._id),
      mode: modeOf(m),
      label: labelOf({ label: m.label, mode: modeOf(m) }),
      createdAt: m.createdAt.toISOString(),
      ...(m.lastMessageAt ? { lastMessageAt: m.lastMessageAt.toISOString() } : {}),
      ...(m.lastMessagePreview ? { lastMessagePreview: m.lastMessagePreview } : {}),
      unreadCount: unreadByMatch.get(String(m._id)) ?? 0,
      user: {
        userId: otherId,
        displayName: p?.displayName ?? "Unknown",
        ...(p?.photos?.[0] ? { photo: p.photos[0] } : {}),
        ...(p?.gender ? { gender: p.gender as MatchSummaryDto["user"]["gender"] } : {}),
        ...(p?.university
          ? { university: p.university as MatchSummaryDto["user"]["university"] }
          : {}),
      },
    };
  });
}

/**
 * Cursor-paginated history, newest first. `before` is a message id (stable even when timestamps tie) or an ISO
 * timestamp; the page holds messages strictly older than it.
 */
export async function getMessages(
  userId: string,
  matchId: string,
  query: MessagesQuery,
): Promise<MessagesPage> {
  await requireActiveMatch(matchId, userId);
  const filter: Record<string, unknown> = { matchId: new Types.ObjectId(matchId) };
  if (query.before) {
    if (/^[a-f\d]{24}$/i.test(query.before)) {
      const ref = await Message.findOne({ _id: query.before, matchId }).select("createdAt").lean();
      if (!ref) throw AppError.badRequest("Unknown cursor");
      filter.$or = [
        { createdAt: { $lt: ref.createdAt } },
        { createdAt: ref.createdAt, _id: { $lt: ref._id } },
      ];
    } else {
      filter.createdAt = { $lt: new Date(query.before) };
    }
  }
  const rows = await Message.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(query.limit + 1)
    .lean();
  const page = rows.slice(0, query.limit);
  return {
    messages: page.map((m) => toMessageDto(m)),
    nextCursor: rows.length > query.limit ? String(page[page.length - 1]!._id) : null,
  };
}

/** Persists a message and bumps the match's lastMessageAt/lastMessagePreview (never backwards). */
export async function sendMessage(userId: string, input: SendMessageInput): Promise<MessageDto> {
  const match = await requireActiveMatch(input.matchId, userId);
  const msg = await Message.create({
    matchId: match._id,
    senderId: new Types.ObjectId(userId),
    receiverId: otherParticipant(match, userId),
    text: input.text,
  });
  await Match.updateOne(
    {
      _id: match._id,
      $or: [{ lastMessageAt: { $exists: false } }, { lastMessageAt: { $lte: msg.createdAt } }],
    },
    { $set: { lastMessageAt: msg.createdAt, lastMessagePreview: messagePreview(input.text) } },
  );
  return toMessageDto(msg, input.clientId);
}

/** Marks everything the other user sent in this match as read by `userId`. */
export async function markRead(
  userId: string,
  matchId: string,
): Promise<{ messageIds: string[]; readAt: string; otherUserId: string }> {
  const match = await requireActiveMatch(matchId, userId);
  const unread = await Message.find({
    matchId: new Types.ObjectId(matchId),
    receiverId: new Types.ObjectId(userId),
    readAt: null,
  })
    .select("_id")
    .lean();
  const readAt = now();
  if (unread.length) {
    await Message.updateMany(
      { _id: { $in: unread.map((m) => m._id) }, readAt: null },
      { $set: { readAt } },
    );
  }
  return {
    messageIds: unread.map((m) => String(m._id)),
    readAt: readAt.toISOString(),
    otherUserId: String(otherParticipant(match, userId)),
  };
}

/**
 * GET /matches/:matchId/profile. Only a member of the (active) match gets it: anyone else, and unknown ids, are 404.
 * The score comes from the same values maths as the deck and is null unless both people finished the interview.
 */
export async function getMatchProfile(
  userId: string,
  matchId: string,
): Promise<MatchProfileResponse> {
  const match = await requireActiveMatch(matchId, userId);
  const otherId = otherParticipant(match, userId);
  const [p, mine, theirs] = await Promise.all([
    Profile.findOne({ userId: otherId }).lean(),
    ValuesProfile.findOne({ userId: new Types.ObjectId(userId), status: "completed" }).lean(),
    ValuesProfile.findOne({ userId: otherId, status: "completed" }).lean(),
  ]);
  if (!p) throw AppError.notFound("Profile not found");
  const a = readTraits(mine);
  const b = readTraits(theirs);
  return {
    matchId: String(match._id),
    matchMode: modeOf(match),
    compatibilityScore: a && b ? compatibilityScore(a, b) : null,
    profile: {
      userId: String(otherId),
      displayName: p.displayName,
      age: ageFromBirthDate(p.birthDate),
      gender: p.gender as MatchProfileResponse["profile"]["gender"],
      university: p.university as MatchProfileResponse["profile"]["university"],
      ...(p.course ? { course: p.course } : {}),
      ...(p.yearOfStudy ? { yearOfStudy: p.yearOfStudy } : {}),
      ...(p.bio ? { bio: p.bio } : {}),
      interests: p.interests ?? [],
      photos: p.photos ?? [],
    },
  };
}

/**
 * DELETE /matches/:matchId. Removes exactly this Match, its Messages and the swipes the two people gave each other IN
 * THIS MATCH'S MODE. The swipes must go too: left behind, the two "right" swipes would make them match again the moment
 * either swipes the other through "See Passed Profiles". A match, and swipes, between the same two people in the other
 * mode are untouched.
 * Non-participants and unknown ids are 404, so ids cannot be probed.
 */
export async function unmatch(
  userId: string,
  matchId: string,
): Promise<UnmatchResponse & { otherUserId: string }> {
  const match = await Match.findById(matchId).lean();
  // Membership is checked against the whole participants array with normalised (string) ids, so it does not matter
  // whether the caller is stored first or second, nor which gender they are.
  if (!match || !match.userIds.some((id) => String(id) === userId)) {
    throw AppError.notFound("Match not found");
  }
  const [userA, userB] = match.userIds;
  await Message.deleteMany({ matchId: match._id });
  // Swipes in BOTH modes go: a leftover right swipe in either one would match them again at once.
  await Swipe.deleteMany({
    $or: [
      { swiperId: userA, targetId: userB },
      { swiperId: userB, targetId: userA },
    ],
  });
  await Match.deleteOne({ _id: match._id });
  return {
    ok: true,
    matchId: String(match._id),
    otherUserId: String(otherParticipant(match, userId)),
  };
}

/**
 * PATCH /matches/:matchId/label. Either participant of an active match may rename it; the label is shared, so the other
 * person sees the new name too. Returns the updated chat plus who to tell.
 */
export async function updateLabel(
  userId: string,
  matchId: string,
  label: string,
): Promise<{ response: UpdateMatchLabelResponse; otherUserId: string; actorName: string }> {
  const match = await Match.findById(matchId).lean();
  if (!match || match.status !== "active" || !match.userIds.some((id) => String(id) === userId)) {
    throw AppError.notFound("Match not found");
  }
  await Match.updateOne({ _id: match._id }, { $set: { label } });
  const [list, actor] = await Promise.all([
    listMatches(userId, matchId),
    Profile.findOne({ userId: new Types.ObjectId(userId) })
      .select("displayName")
      .lean(),
  ]);
  return {
    response: { match: list[0]! },
    otherUserId: String(otherParticipant(match, userId)),
    actorName: actor?.displayName ?? "Someone",
  };
}
