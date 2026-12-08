import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Match, Profile, Swipe } from "../src/models";
import { migrateStudyToFriends } from "../src/services/modeMigration";
import { resetDb, startDb, stopDb } from "./helpers";
import { makePair } from "./chatHelpers";

beforeAll(startDb);
afterAll(stopDb);
beforeEach(resetDb);

describe("migrateStudyToFriends", () => {
  it("rewrites legacy 'study' rows in Profile, Swipe and Match, leaves the rest, and is idempotent", async () => {
    const { a, b, match } = await makePair();
    await Profile.collection.updateOne({ userId: a._id }, { $set: { mode: "study" } });
    await Match.collection.updateOne({ _id: match._id }, { $set: { mode: "study" } });
    await Swipe.collection.insertOne({
      swiperId: a._id,
      targetId: b._id,
      direction: "right",
      mode: "study",
    });
    await Profile.updateOne({ userId: b._id }, { mode: "dating" });

    expect(await migrateStudyToFriends()).toEqual({ profiles: 1, swipes: 1, matches: 1 });
    expect((await Profile.findOne({ userId: a._id }).lean())?.mode).toBe("friends");
    expect((await Profile.findOne({ userId: b._id }).lean())?.mode).toBe("dating");
    expect((await Match.findById(match._id).lean())?.mode).toBe("friends");
    expect((await Swipe.findOne({ swiperId: a._id }).lean())?.mode).toBe("friends");
    expect(await migrateStudyToFriends()).toEqual({ profiles: 0, swipes: 0, matches: 0 });
  });
});
