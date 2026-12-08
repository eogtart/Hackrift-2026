import { Match, Profile, Swipe } from "../models";

/**
 * "study" mode was renamed "friends". Rewrites old rows in Profile, Swipe and Match. Idempotent: a second run matches
 * nothing. It goes through the raw collections because Match.mode is `immutable` (Mongoose strips updates to it) and
 * Mongoose would reject the now-invalid "study" value anyway.
 *
 * Same thing in mongosh:
 *   for (const c of ["profiles", "swipes", "matches"]) db[c].updateMany({ mode: "study" }, { $set: { mode: "friends" } })
 */
export async function migrateStudyToFriends(): Promise<
  Record<"profiles" | "swipes" | "matches", number>
> {
  const run = async (m: typeof Profile | typeof Swipe | typeof Match) =>
    (await m.collection.updateMany({ mode: "study" }, { $set: { mode: "friends" } })).modifiedCount;
  return { profiles: await run(Profile), swipes: await run(Swipe), matches: await run(Match) };
}
