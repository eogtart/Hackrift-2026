import { Types } from "mongoose";
import {
  DECK_SIZE,
  ageFromBirthDate,
  compatibilityScore,
  defaultLabelFor,
  type DeckCard,
  type DeckFilters,
  type Mode,
  type SwipeInput,
  type SwipeResponse,
} from "@hackrift/shared";
import { logger } from "../config/logger";
import { Match, Profile, Swipe, User, ValuesProfile } from "../models";
import { AppError } from "../utils/errors";
import { modeFilter, modeOf } from "../utils/mode";
import { readTraits } from "./interview.service";
import { announceMatch, announceUpgrade } from "./notify.service";

interface Preferences {
  gender: string;
  interestedIn: string[];
  /** Missing on profiles from before modes existed: treated as friends. */
  mode?: string | null;
}

/**
 * Who `me` may see/swipe: an active, complete profile in the SAME mode (photos are optional) as me.
 * Dating mode also requires mutual preference: they are who I am interested in AND I am who they are interested in.
 * Friends mode skips that gender filter: any friends partner is fine.
 */
/** Escapes regex metacharacters, so user text such as "C++" or "(CS" is matched literally and cannot break the query. */
export const escapeRegex = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The extra conditions of the swipe filters. Each active filter narrows the pool: university and year are exact,
 * course is a case-insensitive partial match, interests match when the profile has at least one of them (any case).
 */
export function filterConditions(f: DeckFilters = {}): Record<string, unknown> {
  const q: Record<string, unknown> = {};
  if (f.university) q.university = f.university;
  if (f.yearOfStudy !== undefined) q.yearOfStudy = f.yearOfStudy;
  if (f.course?.trim()) q.course = { $regex: escapeRegex(f.course.trim()), $options: "i" };
  if (f.interests?.length)
    q.interests = { $in: f.interests.map((t) => new RegExp(`^${escapeRegex(t)}$`, "i")) };
  return q;
}

const eligibility = (me: Preferences) => {
  const mode = modeOf(me);
  return {
    isActive: true,
    mode: modeFilter(mode),
    ...(mode === "dating" ? { gender: { $in: me.interestedIn }, interestedIn: me.gender } : {}),
    displayName: { $exists: true, $ne: "" },
    birthDate: { $exists: true },
    university: { $exists: true },
  };
};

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
  alreadyLiked: false, // set by getDeck for pending likes
  compatibilityScore: null, // set by getDeck when both people have completed the values interview
});

/** How many eligible candidates are scored before the best DECK_SIZE are picked (bounds the work per request). */
export const DECK_POOL_SIZE = 200;

/**
 * Up to DECK_SIZE eligible users: not me, not soft-deleted, not already swiped on IN MY CURRENT MODE and not an
 * active match partner in this mode. With `reset` and nothing left, my swipes in this mode are cleared and the deck rebuilt.
 *
 * Without a completed values profile for me the deck is a random sample, exactly as before, with every
 * compatibilityScore null. With one, a random pool of up to DECK_POOL_SIZE eligible candidates is scored against me
 * (see compatibilityScore in shared) and the top DECK_SIZE are returned: scored candidates by score descending, then
 * candidates without a completed profile (null). Ranking the whole pool rather than a sample of 10 is what makes the
 * ordering meaningful. Traits themselves never leave the server; only the resulting number does.
 */
export async function getDeck(
  userId: string,
  me: Preferences,
  opts: { reset?: boolean; filters?: DeckFilters } = {},
): Promise<DeckCard[]> {
  const uid = new Types.ObjectId(userId);
  const mode = modeOf(me);
  const filters = opts.filters ?? {};
  const first = await buildDeck(userId, me, { filters });
  if (first.length > 0 || !opts.reset) return first;
  // Exhausted and the user asked to see passed profiles again: delete only THIS user's passes (left) in THIS mode.
  // Pending one-sided likes are kept and come back flagged alreadyLiked so they can be re-evaluated (see
  // reevaluateSwipe). Matches, messages, the weekly quota and the other mode's swipes are never touched, and
  // active chat partners stay excluded.
  // With filters on, only the passes that match them are recycled: an empty filtered deck must not wipe the rest.
  const filtered = Object.keys(filterConditions(filters)).length > 0;
  const recyclable = filtered
    ? {
        targetId: {
          $in: await Profile.distinct("userId", {
            ...eligibility(me),
            ...filterConditions(filters),
          }),
        },
      }
    : {};
  await Swipe.deleteMany({
    swiperId: uid,
    mode: modeFilter(mode),
    direction: "left",
    ...recyclable,
  });
  const cards = await buildDeck(userId, me, { includePendingLikes: true, filters });
  const liked = new Set(
    (
      await Swipe.distinct("targetId", {
        swiperId: uid,
        mode: modeFilter(mode),
        direction: "right",
        targetId: { $in: cards.map((c) => new Types.ObjectId(c.userId)) },
      })
    ).map(String),
  );
  return cards.map((c) => ({ ...c, alreadyLiked: liked.has(c.userId) }));
}

/**
 * Handles a swipe on someone the swiper already has a PENDING like on, or an active match with, in their current
 * mode. Runs BEFORE the weekly quota is consumed, and neither outcome spends quota. Returns null when the swipe is
 * an ordinary new one (the caller continues with the quota check and recordSwipe).
 *  - active match in this mode: 400 (unmatch from chat instead)
 *  - existing right + incoming left: the like is removed (Swipe deleted), unliked: true
 *  - existing right + incoming right: no-op, the like is kept, unliked: false
 */
export async function reevaluateSwipe(
  userId: string,
  input: SwipeInput,
  me: Preferences,
): Promise<Omit<SwipeResponse, "quota"> | null> {
  if (userId === input.targetUserId) return null; // recordSwipe rejects this
  const uid = new Types.ObjectId(userId);
  const target = new Types.ObjectId(input.targetUserId);
  const mode = modeOf(me);
  const [first, second] = [uid, target].sort((x, y) => String(x).localeCompare(String(y)));
  const matched = await Match.exists({
    pairKey: `${first}_${second}`,
    mode: modeFilter(mode),
    status: "active",
  });
  if (matched) {
    throw new AppError(
      400,
      "ALREADY_MATCHED",
      "You are already matched with this user. Please use the Unmatch feature in chat.",
    );
  }
  const existing = await Swipe.findOne({
    swiperId: uid,
    targetId: target,
    mode: modeFilter(mode),
    direction: "right",
  });
  if (!existing) return null;
  const dto = (direction: SwipeInput["direction"]) => ({
    id: String(existing._id),
    targetUserId: input.targetUserId,
    direction,
    mode,
  });
  if (input.direction === "left") {
    await existing.deleteOne();
    return { swipe: dto("left"), isMatch: false, unliked: true };
  }
  return { swipe: dto("right"), isMatch: false, unliked: false };
}

/** The other person in each of my active matches in this mode. */
async function activePartners(uid: Types.ObjectId, mode: Mode): Promise<Types.ObjectId[]> {
  const matches = await Match.find({ userIds: uid, status: "active", mode: modeFilter(mode) })
    .select("userIds")
    .lean();
  return matches.flatMap((m) => m.userIds).filter((id) => !id.equals(uid));
}

async function buildDeck(
  userId: string,
  me: Preferences,
  opts: { includePendingLikes?: boolean; filters?: DeckFilters } = {},
): Promise<DeckCard[]> {
  const uid = new Types.ObjectId(userId);
  const mode = modeOf(me);
  const [swiped, partners, mine] = await Promise.all([
    // Only swipes given in the viewer's CURRENT mode hide a candidate (legacy swipes without a mode count as friends).
    Swipe.distinct("targetId", {
      swiperId: uid,
      mode: modeFilter(mode),
      ...(opts.includePendingLikes ? { direction: "left" } : {}),
    }),
    // Active chat partners in this mode, even if the swipe record is gone.
    activePartners(uid, mode),
    ValuesProfile.findOne({ userId: uid, status: "completed" }).lean(),
  ]);
  const excluded = [uid, ...swiped, ...partners];
  const myTraits = readTraits(mine);
  const rows = await Profile.aggregate<DeckRow>([
    {
      $match: {
        ...eligibility(me),
        ...filterConditions(opts.filters),
        userId: { $nin: excluded },
      },
    },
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
    { $sample: { size: myTraits ? DECK_POOL_SIZE : DECK_SIZE } },
  ]);
  if (!myTraits) return rows.map(toCard);

  const theirs = await ValuesProfile.find({
    userId: { $in: rows.map((r) => r.userId) },
    status: "completed",
  }).lean();
  const traitsOf = new Map(theirs.map((v) => [String(v.userId), readTraits(v)]));
  const scored = rows.map((row) => {
    const t = traitsOf.get(String(row.userId));
    return { row, score: t ? compatibilityScore(myTraits, t) : null };
  });
  // Array.prototype.sort is stable: equal scores (and all the nulls) keep their random order from $sample.
  scored.sort((a, b) =>
    a.score === b.score ? 0 : a.score === null ? 1 : b.score === null ? -1 : b.score - a.score,
  );
  return scored
    .slice(0, DECK_SIZE)
    .map(({ row, score }) => ({ ...toCard(row), compatibilityScore: score }));
}

/**
 * Makes or moves THE chat of a pair (one Match per pair, whatever the mode). No chat yet: creates it in `mode`
 * (`created`). An active chat already in another mode: moves it to `mode` with that mode's default label, keeping
 * every message (`upgraded`; only the request that actually changed it reports it, so the notice is written once).
 * Already in `mode`: nothing changes. `created` is true only for the request that inserted it.
 */
async function upsertMatch(
  a: Types.ObjectId,
  b: Types.ObjectId,
  mode: Mode,
): Promise<{ id: string; created: boolean; upgraded: boolean }> {
  const [first, second] = [a, b].sort((x, y) => String(x).localeCompare(String(y)));
  const pairKey = `${first}_${second}`;
  const label = defaultLabelFor(mode);
  const created = (id: unknown) => ({ id: String(id), created: true, upgraded: false });
  const existing = await Match.findOne({ pairKey }).lean();
  if (!existing) {
    try {
      const doc = await Match.create({
        userIds: [first, second],
        pairKey,
        status: "active",
        mode,
        label,
      });
      return created(doc._id);
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      // lost the creation race: the winner announces it. Fall through and treat theirs as the existing chat.
    }
  }
  const current = existing ?? (await Match.findOne({ pairKey }).lean())!;
  if (current.status !== "active") {
    // a chat that was ended: the pair starts over
    const won = await Match.findOneAndUpdate(
      { _id: current._id, status: { $ne: "active" } },
      { $set: { status: "active", mode, label }, $unset: { unmatchedBy: 1 } },
      { new: true },
    );
    return { id: String(current._id), created: !!won, upgraded: false };
  }
  if (modeOf(current) === mode) return { id: String(current._id), created: false, upgraded: false };
  // `mode: { $ne }` makes this atomic: of two simultaneous swipes only one wins and writes the notice.
  const won = await Match.findOneAndUpdate(
    { _id: current._id, mode: { $ne: mode } },
    { $set: { mode, label, updatedAt: new Date() } },
    { new: true },
  );
  return { id: String(current._id), created: false, upgraded: !!won };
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

  // The swiper's mode, saved with the swipe and never changed: the mode of the deck they swiped from.
  const mode = modeOf(me);
  let swipeId: string;
  try {
    swipeId = String(
      (await Swipe.create({ swiperId: uid, targetId: target, direction: input.direction, mode }))
        ._id,
    );
  } catch (err) {
    if ((err as { code?: number }).code === 11000)
      throw AppError.conflict("Already swiped on this user in this mode");
    throw err;
  }

  const swipe = { id: swipeId, targetUserId: input.targetUserId, direction: input.direction, mode };
  // A match needs the other person's right swipe to have been given in THIS mode (swipes from before modes count as
  // friends), so a like from another mode can never turn into a match here.
  if (
    input.direction === "right" &&
    (await Swipe.exists({
      swiperId: target,
      targetId: uid,
      direction: "right",
      mode: modeFilter(mode),
    }))
  ) {
    // Re-check both people's modes NOW, from the database: either may have switched since the deck was built (or since
    // `me` was loaded), and a match must be made in one mode that both are still in. The swipe stays recorded.
    const current = await Profile.find({ userId: { $in: [uid, target] } })
      .select("mode")
      .lean();
    if (current.length !== 2 || current.some((p) => modeOf(p) !== mode)) {
      return { swipe, isMatch: false };
    }
    const match = await upsertMatch(uid, target, mode);
    if (match.upgraded) {
      // Awaited: the system message is in the chat before the swipe response, so a client that opens it sees it.
      await announceUpgrade(match.id, userId, input.targetUserId, mode).catch((err) =>
        logger.error({ err }, "match upgrade announcement failed"),
      );
    }
    if (match.created) {
      void announceMatch(match.id, userId, input.targetUserId, mode).catch((err) =>
        logger.error({ err }, "match announcement failed"),
      );
    }
    return { swipe, isMatch: true, matchId: match.id };
  }
  return { swipe, isMatch: false };
}
