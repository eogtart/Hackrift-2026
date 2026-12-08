import { randomBytes } from "node:crypto";
import { Types } from "mongoose";
import { getIo } from "../realtime/registry";
import { now } from "../utils/clock";
import {
  Match,
  Message,
  Profile,
  RefreshToken,
  Swipe,
  SwipeQuota,
  PlaceRecommendation,
  RecommendQuota,
  InterviewQuota,
  UnreadNotification,
  User,
  ValuesProfile,
} from "../models";
import { AppError } from "../utils/errors";

async function requireActiveUser(userId: string) {
  const user = await User.findOne({ _id: userId, deletedAt: null });
  if (!user) throw AppError.unauthorized("Account unavailable");
  return user;
}

export async function getMe(userId: string) {
  const u = await requireActiveUser(userId);
  return {
    id: String(u._id),
    email: u.email,
    emailVerified: u.emailVerified,
    pdpaConsentAt: u.pdpaConsentAt,
    pdpaConsentVersion: u.pdpaConsentVersion,
    createdAt: u.createdAt,
  };
}

/**
 * PDPA soft delete. Idempotent; the user doc is updated last so a partial failure can be retried.
 * Cascade: refresh tokens deleted; swipes made/received deleted; profile + values profile + quota
 * deleted; matches set to unmatched and each live partner told (`matchRemoved`); the user's messages blanked
 * (the other party keeps the thread).
 * The User row remains (deletedAt set, email/password anonymised) for referential integrity.
 */
export async function deleteAccount(userId: string): Promise<{ deletedAt: Date }> {
  const uid = new Types.ObjectId(userId);
  const existing = await User.findById(uid).select("deletedAt");
  if (!existing) throw AppError.unauthorized("Account unavailable");
  if (existing.deletedAt) return { deletedAt: existing.deletedAt };

  const deletedAt = now();
  // Who to tell afterwards: only people whose match is still live (already-unmatched ones have nothing to remove).
  const live = await Match.find({ userIds: uid, status: "active" }).select("userIds").lean();
  await RefreshToken.deleteMany({ userId: uid });
  await Swipe.deleteMany({ $or: [{ swiperId: uid }, { targetId: uid }] });
  await Promise.all([
    Profile.deleteOne({ userId: uid }),
    ValuesProfile.deleteOne({ userId: uid }),
    SwipeQuota.deleteMany({ userId: uid }),
    PlaceRecommendation.deleteMany({ userId: uid }), // contains free-text prompts the user wrote
    RecommendQuota.deleteMany({ userId: uid }),
    InterviewQuota.deleteMany({ userId: uid }),
    UnreadNotification.deleteMany({ userId: uid }),
    Match.updateMany({ userIds: uid }, { status: "unmatched", unmatchedBy: uid }),
    Message.updateMany({ senderId: uid }, { text: "[deleted]" }),
  ]);
  await User.updateOne(
    { _id: uid },
    {
      $set: {
        email: `deleted+${userId}@deleted.invalid`,
        passwordHash: `deleted:${randomBytes(16).toString("hex")}`, // not a valid argon2 hash -> login impossible
        emailVerified: false,
        deletedAt,
        "deletion.status": "completed",
        "deletion.completedAt": deletedAt,
      },
      $unset: { emailVerifiedAt: "", lastLoginAt: "", pushToken: "" }, // device identifier goes with the account
    },
  );
  const io = getIo();
  io?.in(`user:${userId}`).disconnectSockets(true); // end live chat connections immediately
  // Tell each partner the match is gone so their chat list drops it live. Sent after the account is marked deleted.
  for (const m of live) {
    const partner = m.userIds.find((id) => String(id) !== userId);
    if (partner) io?.to(`user:${String(partner)}`).emit("matchRemoved", { matchId: String(m._id) });
  }
  await User.updateOne(
    { _id: uid, "deletion.requestedAt": null },
    { $set: { "deletion.requestedAt": deletedAt } },
  );
  return { deletedAt };
}

/** PDPA access request: everything we hold about the user, as JSON. Never includes secrets/hashes/embeddings. */
export async function exportData(userId: string) {
  const user = await requireActiveUser(userId);
  const uid = user._id;
  const [profile, valuesProfile, swipesMade, matches, quota, recommendations] = await Promise.all([
    Profile.findOne({ userId: uid }).lean(),
    ValuesProfile.findOne({ userId: uid }).lean(), // includes the free-text answers
    Swipe.find({ swiperId: uid }).lean(),
    Match.find({ userIds: uid }).lean(),
    SwipeQuota.find({ userId: uid }).lean(),
    PlaceRecommendation.find({ userId: uid }).sort({ createdAt: 1 }).lean(),
  ]);
  const messages = await Message.find({ matchId: { $in: matches.map((m) => m._id) } })
    .sort({ createdAt: 1 })
    .lean();
  return {
    exportedAt: now().toISOString(),
    user: {
      id: String(uid),
      email: user.email,
      emailVerified: user.emailVerified,
      emailVerifiedAt: user.emailVerifiedAt,
      pdpaConsentAt: user.pdpaConsentAt,
      pdpaConsentVersion: user.pdpaConsentVersion,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
    },
    profile,
    valuesProfile,
    swipesMade: swipesMade.map((s) => ({
      targetUserId: String(s.targetId),
      direction: s.direction,
      createdAt: s.createdAt,
    })),
    swipeQuota: quota.map((q) => ({ weekStart: q.weekStart, used: q.used })),
    dateIdeas: recommendations.map((r) => ({
      id: String(r._id),
      prompt: r.prompt,
      places: r.places,
      createdAt: r.createdAt,
    })),
    matches: matches.map((m) => ({
      id: String(m._id),
      status: m.status,
      createdAt: m.createdAt,
      otherUserId: String(m.userIds.find((id) => String(id) !== String(uid))),
      messages: messages
        .filter((x) => String(x.matchId) === String(m._id))
        .map((x) => ({
          id: String(x._id),
          fromMe: String(x.senderId) === String(uid),
          text: x.text,
          createdAt: x.createdAt,
          readAt: x.readAt,
        })),
    })),
  };
}
