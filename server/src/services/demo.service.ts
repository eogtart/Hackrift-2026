import { randomBytes } from "node:crypto";
import { Types } from "mongoose";
import { defaultLabelFor, type Mode } from "@hackrift/shared";
import { DEMO_EMAIL, DEMO_PARTNER, DEMO_PARTNER_EMAIL, DEMO_WELCOME_TEXT } from "../config/demo";
import {
  InterviewQuota,
  Match,
  Message,
  PlaceRecommendation,
  Profile,
  RecommendQuota,
  Swipe,
  SwipeQuota,
  UnreadNotification,
  User,
} from "../models";
import { getIo } from "../realtime/registry";
import { AppError } from "../utils/errors";
import { modeOf } from "../utils/mode";
import { announceMatch, messagePreview } from "./notify.service";

export interface DemoResetResult {
  matches: number;
  messages: number;
  swipes: number;
}

/** The demo account's id, or an error: 401 for an unknown/deleted account, 403 for anyone who is not the demo account. */
async function requireDemoUser(userId: string): Promise<Types.ObjectId> {
  const user = await User.findOne({ _id: userId, deletedAt: null }).select("email").lean();
  if (!user) throw AppError.unauthorized("Account unavailable");
  if (user.email !== DEMO_EMAIL) throw AppError.forbidden("Only the demo account can use this");
  return new Types.ObjectId(userId);
}

/**
 * Puts the public demo account back to its "first step" so every recording or presentation starts the same: no
 * swipes (the whole deck is available again), no matches or chat messages (so Sarah's chat is gone until the demo
 * swipes right on her again), a full swipe/planner/interview allowance and an empty planner history. The profile and
 * the completed values profile are kept (the app restores the profile itself on sign-in, and the values interview
 * costs an AI call).
 *
 * Only ever touches the demo account's own data; any other account gets a 403. Matches are deleted outright (not
 * "unmatched") because the account is a throwaway, and each live partner is told so their chat list updates.
 */
export async function resetDemoAccount(userId: string): Promise<DemoResetResult> {
  const uid = await requireDemoUser(userId);
  const matches = await Match.find({ userIds: uid }).select("userIds").lean();
  const matchIds = matches.map((m) => m._id);

  const [messages, swipes] = await Promise.all([
    Message.deleteMany({ matchId: { $in: matchIds } }),
    Swipe.deleteMany({ $or: [{ swiperId: uid }, { targetId: uid }] }), // both directions: they will see her again too
  ]);
  await Promise.all([
    Match.deleteMany({ _id: { $in: matchIds } }),
    UnreadNotification.deleteMany({ $or: [{ userId: uid }, { matchId: { $in: matchIds } }] }),
    SwipeQuota.deleteMany({ userId: uid }),
    RecommendQuota.deleteMany({ userId: uid }),
    InterviewQuota.deleteMany({ userId: uid }),
    PlaceRecommendation.deleteMany({ userId: uid }),
  ]);

  const io = getIo();
  for (const m of matches) {
    const partner = m.userIds.find((id) => String(id) !== userId);
    if (partner) io?.to(`user:${String(partner)}`).emit("matchRemoved", { matchId: String(m._id) });
  }
  return {
    matches: matches.length,
    messages: messages.deletedCount,
    swipes: swipes.deletedCount,
  };
}

/** Born about 21 years and a quarter ago, so her card and profile say 21 whatever today's date is. */
const sarahBirthDate = (): Date => new Date(Date.now() - (21 * 365.25 + 90) * 86_400_000);

/**
 * Sarah is a real but hidden account: her profile has `isActive: false` ("not discoverable"), so she never appears in
 * anyone's deck and nobody can swipe on her, yet her user and profile exist so a chat with her lists and opens like
 * any other. Created on first use, and kept in step with the demo account's mode.
 */
async function ensureDemoPartner(mode: Mode): Promise<Types.ObjectId> {
  const user = await User.findOneAndUpdate(
    { email: DEMO_PARTNER_EMAIL },
    {
      $setOnInsert: {
        email: DEMO_PARTNER_EMAIL,
        passwordHash: `demo-partner:${randomBytes(16).toString("hex")}`, // not an argon2 hash: nobody can log in as her
        pdpaConsentAt: new Date(),
        pdpaConsentVersion: "demo",
      },
    },
    { upsert: true, new: true },
  );
  const {
    displayName,
    gender,
    interestedIn,
    university,
    course,
    yearOfStudy,
    bio,
    interests,
    photos,
  } = DEMO_PARTNER;
  await Profile.findOneAndUpdate(
    { userId: user._id },
    {
      $set: {
        displayName,
        birthDate: sarahBirthDate(),
        gender,
        interestedIn: [...interestedIn],
        university,
        course,
        yearOfStudy,
        bio,
        interests: [...interests],
        photos: [...photos],
        mode,
        isActive: false,
      },
    },
    { upsert: true },
  );
  return user._id;
}

export interface DemoMatchResult {
  matchId: string;
  mode: Mode;
}

/**
 * What swiping right on Sarah does in Demo Mode: a REAL chat between the demo account and Sarah, in the demo
 * account's current mode, with her welcome message already in it, so it shows in GET /matches and opens in the Chat
 * tab. Idempotent: a second call returns the same chat and never writes a second welcome. The demo account only.
 */
export async function createDemoMatch(userId: string): Promise<DemoMatchResult> {
  const uid = await requireDemoUser(userId);
  const me = await Profile.findOne({ userId: uid }).select("mode").lean();
  const mode = me ? modeOf(me) : "friends";
  const sarah = await ensureDemoPartner(mode);

  const [first, second] = [uid, sarah].sort((x, y) => String(x).localeCompare(String(y)));
  const pairKey = `${first}_${second}`;
  const label = defaultLabelFor(mode);
  let created = false;
  let match = await Match.findOne({ pairKey });
  if (!match) {
    try {
      match = await Match.create({
        userIds: [first, second],
        pairKey,
        status: "active",
        mode,
        label,
      });
      created = true;
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      match = await Match.findOne({ pairKey }); // lost a race with a double tap: use theirs
    }
  }
  if (!match) throw AppError.notFound("Could not create the demo chat");
  if (match.status !== "active" || modeOf(match) !== mode) {
    created = created || match.status !== "active";
    match.status = "active";
    match.mode = mode;
    match.label = label;
    match.unmatchedBy = undefined;
    await match.save();
  }

  if ((await Message.countDocuments({ matchId: match._id })) === 0) {
    const msg = await Message.create({
      matchId: match._id,
      senderId: sarah,
      receiverId: uid,
      text: DEMO_WELCOME_TEXT,
    });
    await Match.updateOne(
      { _id: match._id },
      {
        $set: {
          lastMessageAt: msg.createdAt,
          lastMessagePreview: messagePreview(DEMO_WELCOME_TEXT),
        },
      },
    );
  }

  // Tell the open app live (its chat list adds the chat); only the request that actually made the chat announces it.
  if (created) {
    await announceMatch(String(match._id), userId, String(sarah), mode).catch(() => undefined);
  }
  return { matchId: String(match._id), mode };
}
