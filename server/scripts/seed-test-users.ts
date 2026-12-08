/**
 * WIPES the dev database and seeds 20 mock Singapore university students (male1..10 / female1..10 @test.com), each
 * with a completed profile, a completed values profile and a gender-matched JPEG portrait, so swiping, compatibility
 * ranking, matching and chat can be checked by hand. Prints a credentials table at the end.
 *
 *   npm run seed:test-users -w @hackrift/server
 *
 * EVERYTHING is deleted first: users (your own login accounts too), profiles, values profiles, swipes, matches,
 * messages, saved date ideas, and the swipe / date-planner / interview quota rows and refresh tokens that belong to
 * those users (they are separate collections, not fields on the user, so wiping users alone would leave them behind).
 * Existing (non-seed) data from before the "study" -> "friends" rename: `npm run db:migrate-friends -w @hackrift/server`
 * (updateMany({ mode: "study" }, { $set: { mode: "friends" } }) on Profile, Swipe and Match).
 * Refuses to run when NODE_ENV=production, or when MONGODB_URI is not this machine unless SEED_ALLOW_REMOTE=true.
 */
import "./silence-logs"; // import first: keeps request logs out of the output
import mongoose from "mongoose";
import { connectDb } from "../src/config/db";
import { env } from "../src/config/env";
import { MAX_YEAR_OF_STUDY, MIN_YEAR_OF_STUDY } from "@hackrift/shared";
import {
  InterviewQuota,
  Match,
  Message,
  PlaceRecommendation,
  Profile,
  RecommendQuota,
  RefreshToken,
  Swipe,
  SwipeQuota,
  User,
  ValuesProfile,
} from "../src/models";
import { hashPassword } from "../src/utils/password";
import { PASSWORD, STUDENTS, formatTable, isLocalMongoUri } from "./seedData";

const SEED_PASSWORD = process.env.SEED_PASSWORD ?? PASSWORD;

const COLLECTIONS = [
  ["users", User],
  ["profiles", Profile],
  ["values profiles", ValuesProfile],
  ["swipes", Swipe],
  ["matches", Match],
  ["messages", Message],
  ["date ideas", PlaceRecommendation],
  ["swipe quotas", SwipeQuota],
  ["date-planner quotas", RecommendQuota],
  ["interview quotas", InterviewQuota],
  ["refresh tokens", RefreshToken],
] as const;

async function run() {
  if (env.NODE_ENV === "production") {
    throw new Error("Refusing to run: NODE_ENV is production. This script deletes ALL data.");
  }
  if (!isLocalMongoUri(env.MONGODB_URI) && process.env.SEED_ALLOW_REMOTE !== "true") {
    throw new Error(
      "Refusing to run: MONGODB_URI does not point at this machine and this script deletes ALL users. " +
        "Set SEED_ALLOW_REMOTE=true only if you really mean it.",
    );
  }
  await connectDb();
  console.log(`Database: ${mongoose.connection.name} (${mongoose.connection.host})`);

  // 1) Full wipe.
  const wiped: string[] = [];
  for (const [label, model] of COLLECTIONS) {
    const res = await (model as typeof User).deleteMany({});
    wiped.push(`${res.deletedCount} ${label}`);
  }
  console.log(`Wiped: ${wiped.join(", ")}.`);

  // 2) Seed. One argon2 hash is reused: the salt is inside the hash and all share a dev password.
  const passwordHash = await hashPassword(SEED_PASSWORD);
  const now = new Date();
  for (const s of STUDENTS) {
    const user = await User.create({
      email: s.email,
      passwordHash,
      emailVerified: true,
      emailVerifiedAt: now,
      pdpaConsentAt: now,
      pdpaConsentVersion: env.PDPA_CONSENT_VERSION,
    });
    await Profile.create({
      userId: user._id,
      displayName: s.name,
      birthDate: new Date(`${s.born}T00:00:00.000Z`),
      gender: s.gender,
      interestedIn: [s.gender === "male" ? "female" : "male"],
      university: s.university,
      mode: s.mode,
      course: s.course,
      // 1 to 4 are years, 5 is Graduate: older data with a bigger number is clamped to 5
      yearOfStudy: Math.min(MAX_YEAR_OF_STUDY, Math.max(MIN_YEAR_OF_STUDY, s.year)),
      bio: s.bio,
      interests: s.interests,
      photos: [s.avatar],
      isActive: true,
    });
    await ValuesProfile.create({
      userId: user._id,
      status: "completed",
      traits: s.traits,
      interviewSummary: s.summary,
      answers: [],
      completedAt: now,
    });
  }

  // 3) Read back what is actually in the database and print the credentials table.
  const users = await User.find({}).select("email").lean();
  const profiles = await Profile.find({}).lean();
  const byUser = new Map(profiles.map((p) => [String(p.userId), p]));
  const rows = users
    .map((u) => {
      const p = byUser.get(String(u._id));
      return [
        u.email,
        SEED_PASSWORD,
        p?.displayName ?? "?",
        p?.gender ?? "?",
        (p?.interestedIn ?? []).join(", "),
        p?.university ?? "?",
        p?.mode ?? "?",
        p?.photos?.[0] ?? "(no photo)",
      ];
    })
    .sort((a, b) => a[0]!.localeCompare(b[0]!, "en", { numeric: true }));
  const header = [
    "Email",
    "Password",
    "Name",
    "Gender",
    "Interested In",
    "University",
    "Mode",
    "Photo URL",
  ];
  console.log(`\n${formatTable(header, rows)}`);
  const males = rows.filter((r) => r[3] === "male").length;
  const females = rows.filter((r) => r[3] === "female").length;
  const friends = rows.filter((r) => r[6] === "friends").length;
  console.log(
    `\nWiped everything and generated ${males} males and ${females} females with completed profiles, values and portraits ` +
      `(${friends} in friends mode, ${rows.length - friends} in dating mode).`,
  );
  console.log(
    "Your own accounts were deleted too: register again in the app to test as yourself, or log in as a seeded user.",
  );
}

async function main() {
  let failed = false;
  try {
    await run();
  } catch (err) {
    failed = true;
    console.error("Seeding failed:", err instanceof Error ? err.message : err);
  } finally {
    await mongoose.disconnect().catch(() => undefined);
  }
  process.exit(failed ? 1 : 0);
}

void main();
