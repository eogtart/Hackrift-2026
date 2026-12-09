import { Types } from "mongoose";
import { DEMO_EMAIL } from "../config/demo";
import {
  InterviewQuota,
  Match,
  Message,
  PlaceRecommendation,
  RecommendQuota,
  Swipe,
  SwipeQuota,
  UnreadNotification,
  User,
} from "../models";
import { getIo } from "../realtime/registry";
import { AppError } from "../utils/errors";

export interface DemoResetResult {
  matches: number;
  messages: number;
  swipes: number;
}

/**
 * Puts the public demo account back to its "first step" so every recording or presentation starts the same: no
 * swipes (the whole deck is available again), no matches or chat messages, a full swipe/planner/interview
 * allowance and an empty planner history. The profile and the completed values profile are kept (the app restores
 * the profile itself on sign-in, and the values interview costs an AI call).
 *
 * Only ever touches the demo account's own data; any other account gets a 403. Matches are deleted outright (not
 * "unmatched") because the account is a throwaway, and each live partner is told so their chat list updates.
 */
export async function resetDemoAccount(userId: string): Promise<DemoResetResult> {
  const user = await User.findOne({ _id: userId, deletedAt: null }).select("email").lean();
  if (!user) throw AppError.unauthorized("Account unavailable");
  if (user.email !== DEMO_EMAIL) throw AppError.forbidden("Only the demo account can be reset");

  const uid = new Types.ObjectId(userId);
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
