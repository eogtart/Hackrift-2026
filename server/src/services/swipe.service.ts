import { Types } from "mongoose";
import {
  DECK_SIZE,
  ageFromBirthDate,
  type DeckCard,
  type SwipeInput,
  type SwipeResponse,
} from "@hackrift/shared";
import { logger } from "../config/logger";
import { Match, Profile, Swipe, User } from "../models";
import { AppError } from "../utils/errors";
import { notifyMatch } from "./notify.service";

interface Preferences {
  gender: string;
  interestedIn: string[];
}

/**
 * Who `me` may see/swipe: active, complete profile (>= 1 photo), they are who I am interested in AND I am who
 * they are interested in (mutual preference).
 */
const eligibility = (me: Preferences) => ({
  isActive: true,
  gender: { $in: me.interestedIn },
  interestedIn: me.gender,
  "photos.0": { $exists: true },
  displayName: { $exists: true, $ne: "" },
  birthDate: { $exists: true },
  university: { $exists: true },
});

interface DeckRow {
  userId: Types.ObjectId;
  displayName: string;
  birthDate: Date;
  gender: DeckCard["gender"];
  university: DeckCard["university"];
  course?: string;
  yearOfStudy?: number;
  bio?: string;
  interests?: string[];
  photos: string[];
}

// Public card: no email, no birth date (age only), no internal flags.
const toCard = (r: DeckRow): DeckCard => ({
  userId: String(r.userId),
  displayName: r.displayName,
  age: ageFromBirthDate(r.birthDate),
  gender: r.gender,
  university: r.university,
  ...(r.course ? { course: r.course } : {}),
  ...(r.yearOfStudy ? { yearOfStudy: r.yearOfStudy } : {}),
  ...(r.bio ? { bio: r.bio } : {}),
  interests: r.interests ?? [],
  photos: r.photos,
  compatibilityScore: null, // filled in by the matching step
});

/** Up to DECK_SIZE random eligible users: not me, not soft-deleted, not already swiped on. */
export async function getDeck(userId: string, me: Preferences): Promise<DeckCard[]> {
  const uid = new Types.ObjectId(userId);
  const swiped = await Swipe.distinct("targetId", { swiperId: uid });
  const rows = await Profile.aggregate<DeckRow>([
    { $match: { ...eligibility(me), userId: { $nin: [uid, ...swiped] } } },
    {
      $lookup: {
        from: User.collection.name,
        localField: "userId",
        foreignField: "_id",
        pipeline: [{ $match: { deletedAt: null } }, { $project: { _id: 1 } }],
        as: "owner",
      },
    },
    { $match: { "owner.0": { $exists: true } } },
    { $sample: { size: DECK_SIZE } },
  ]);
  return rows.map(toCard);
}

/**
 * Atomic upsert on the unique pairKey, so concurrent mutual swipes yield exactly one Match. `created` is true only
 * for the request that actually inserted it, so "It's a Match!" is pushed once, not once per simultaneous swipe.
 */
async function upsertMatch(
  a: Types.ObjectId,
  b: Types.ObjectId,
): Promise<{ id: string; created: boolean }> {
  const [first, second] = [a, b].sort((x, y) => String(x).localeCompare(String(y)));
  const pairKey = `${first}_${second}`;
  try {
    const res = await Match.findOneAndUpdate(
      { pairKey },
      { $setOnInsert: { userIds: [first, second], status: "active" } },
      { upsert: true, new: true, includeResultMetadata: true },
    );
    return { id: String(res.value!._id), created: res.lastErrorObject?.updatedExisting === false };
  } catch (err) {
    if ((err as { code?: number }).code !== 11000) throw err;
    // lost the upsert race: use the winner's match (the winner sends the notification)
    return { id: String((await Match.findOne({ pairKey }).lean())!._id), created: false };
  }
}

/**
 * Records a swipe and, on a mutual "right", creates the Match. The swipe is persisted BEFORE the reverse lookup,
 * so when two users swipe right at the same instant at least one of them sees the other's swipe.
 * Quota is enforced upstream by swipeLimiter.
 */
export async function recordSwipe(
  userId: string,
  input: SwipeInput,
  me: Preferences,
): Promise<Omit<SwipeResponse, "quota">> {
  if (userId === input.targetUserId) throw AppError.badRequest("You cannot swipe on yourself");
  const uid = new Types.ObjectId(userId);
  const target = new Types.ObjectId(input.targetUserId);
  const [eligible, owner] = await Promise.all([
    Profile.exists({ ...eligibility(me), userId: target }),
    User.exists({ _id: target, deletedAt: null }),
  ]);
  if (!eligible || !owner) throw AppError.notFound("User not found");

  let swipeId: string;
  try {
    swipeId = String(
      (await Swipe.create({ swiperId: uid, targetId: target, direction: input.direction }))._id,
    );
  } catch (err) {
    if ((err as { code?: number }).code === 11000)
      throw AppError.conflict("Already swiped on this user");
    throw err;
  }

  const swipe = { id: swipeId, targetUserId: input.targetUserId, direction: input.direction };
  if (
    input.direction === "right" &&
    (await Swipe.exists({ swiperId: target, targetId: uid, direction: "right" }))
  ) {
    const match = await upsertMatch(uid, target);
    if (match.created) {
      void notifyMatch(match.id, userId, input.targetUserId).catch((err) =>
        logger.error({ err }, "match notification failed"),
      );
    }
    return { swipe, isMatch: true, matchId: match.id };
  }
  return { swipe, isMatch: false };
}
