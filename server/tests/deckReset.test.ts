import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Match, Message, Swipe, SwipeQuota } from "../src/models";
import { app, bearer, resetDb, seedProfiledUser, startDb, stopDb } from "./helpers";
import { tokenFor } from "./chatHelpers";

beforeAll(startDb);
afterAll(stopDb);
beforeEach(resetDb);

const as = (id: unknown) => bearer(tokenFor(String(id)));
const swipe = (from: unknown, to: unknown, direction: "left" | "right") =>
  request(app)
    .post("/api/v1/swipes")
    .set(as(from))
    .send({ targetUserId: String(to), direction });
const deck = async (id: unknown, query = "") =>
  (await request(app).get(`/api/v1/swipes/deck${query}`).set(as(id))).body.deck as {
    userId: string;
  }[];
const person = (mode: "study" | "dating", gender: "male" | "female") =>
  seedProfiledUser({ mode, gender, interestedIn: [gender === "male" ? "female" : "male"] });

describe("deck reset & refresh", () => {
  it("empty deck stays empty, reset=true repopulates non-matched candidates; matches, messages and quota are untouched", async () => {
    const me = await person("study", "male");
    const matched = await person("study", "female");
    const passed = await person("study", "female");
    const other = await person("study", "female");

    // matched: mutual right swipe -> active Study match with a message
    await swipe(matched._id, me._id, "right");
    const m = await swipe(me._id, matched._id, "right");
    expect(m.body.isMatch).toBe(true);
    await Message.create({
      matchId: m.body.matchId,
      senderId: me._id,
      receiverId: matched._id,
      text: "hi",
    });
    // the other two are passed on (3 swipes = the whole weekly quota)
    await swipe(me._id, passed._id, "left");
    await swipe(me._id, other._id, "left");

    const quotaBefore = await SwipeQuota.findOne({ userId: me._id }).lean();
    expect(quotaBefore?.used).toBe(3);

    // every candidate swiped: empty state, and a plain GET never recycles
    expect(await deck(me._id)).toEqual([]);
    expect(await deck(me._id, "?reset=false")).toEqual([]);

    // reset: only the passed people come back, never the active chat partner
    const ids = (await deck(me._id, "?reset=true")).map((c) => c.userId).sort();
    expect(ids).toEqual([String(passed._id), String(other._id)].sort());

    // only my passes (left) in this mode were deleted; my like of the chat partner and her swipe on me are kept
    expect(await Swipe.countDocuments({ swiperId: me._id, direction: "left" })).toBe(0);
    expect(await Swipe.countDocuments({ swiperId: me._id, direction: "right" })).toBe(1);
    expect(await Swipe.countDocuments({ swiperId: matched._id })).toBe(1);

    // matches, messages and quota are exactly as before
    expect(await Match.countDocuments()).toBe(1);
    expect(String((await Match.findOne().lean())?._id)).toBe(m.body.matchId);
    expect(await Message.countDocuments()).toBe(1);
    const quotaAfter = await SwipeQuota.findOne({ userId: me._id }).lean();
    expect(quotaAfter?.used).toBe(3);
    expect(String(quotaAfter?._id)).toBe(String(quotaBefore?._id));
    const quota = await request(app).get("/api/v1/swipes/quota").set(as(me._id));
    expect(quota.body).toMatchObject({ used: 3, remaining: 0 });
  });

  it("reset=true does nothing while candidates remain", async () => {
    const me = await person("study", "male");
    const a = await person("study", "female");
    const b = await person("study", "female");
    await swipe(me._id, a._id, "left");
    expect((await deck(me._id, "?reset=true")).map((c) => c.userId)).toEqual([String(b._id)]);
    expect(await Swipe.countDocuments({ swiperId: me._id })).toBe(1); // nothing was deleted
  });

  it("with no passes, reset falls back to the other non-matched swipes in this mode", async () => {
    const me = await person("study", "male");
    const liked = await person("study", "female");
    await swipe(me._id, liked._id, "right"); // liked, no reply yet
    expect(await deck(me._id)).toEqual([]);
    expect((await deck(me._id, "?reset=true")).map((c) => c.userId)).toEqual([String(liked._id)]);
    expect(await Swipe.countDocuments({ swiperId: me._id })).toBe(0);
  });

  it("rejects an invalid reset value", async () => {
    const me = await person("study", "male");
    const res = await request(app).get("/api/v1/swipes/deck?reset=yes").set(as(me._id));
    expect(res.status).toBe(400);
  });

  it("passing on everyone, then reset: old left swipes deleted, other mode / match / messages / quota untouched", async () => {
    const me = await person("study", "male");
    const partner = await person("study", "female");
    const a = await person("study", "female");
    const b = await person("study", "female");
    await swipe(partner._id, me._id, "right");
    const m = await swipe(me._id, partner._id, "right");
    await Message.create({
      matchId: m.body.matchId,
      senderId: partner._id,
      receiverId: me._id,
      text: "hello",
    });
    await Swipe.create({ swiperId: me._id, targetId: a._id, direction: "left", mode: "dating" });
    await Swipe.create({ swiperId: me._id, targetId: b._id, direction: "right", mode: "dating" });
    await swipe(me._id, a._id, "left");
    await swipe(me._id, b._id, "left");
    const quotaBefore = await SwipeQuota.findOne({ userId: me._id }).lean();

    expect(await deck(me._id)).toEqual([]);
    const ids = (await deck(me._id, "?reset=true")).map((c) => c.userId).sort();
    expect(ids).toEqual([String(a._id), String(b._id)].sort());

    expect(await Swipe.countDocuments({ swiperId: me._id, mode: "study", direction: "left" })).toBe(
      0,
    );
    expect(await Swipe.countDocuments({ swiperId: me._id, mode: "dating" })).toBe(2);
    expect(await Match.countDocuments()).toBe(1);
    expect(await Message.countDocuments()).toBe(1);
    expect(await SwipeQuota.findOne({ userId: me._id }).lean()).toEqual(quotaBefore);
  });

  it("reset only clears the active mode's swipes", async () => {
    const me = await person("study", "male");
    const her = await person("study", "female");
    await swipe(me._id, her._id, "left"); // study swipe
    await Swipe.create({ swiperId: me._id, targetId: her._id, direction: "left", mode: "dating" });
    expect(await deck(me._id)).toEqual([]);
    expect(await deck(me._id, "?reset=true")).toHaveLength(1);
    const left = await Swipe.find({ swiperId: me._id }).lean();
    expect(left.map((s) => s.mode)).toEqual(["dating"]);
  });

  it("an active chat partner is excluded even without a swipe record", async () => {
    const me = await person("study", "male");
    const her = await person("study", "female");
    await swipe(her._id, me._id, "right");
    await swipe(me._id, her._id, "right");
    await Swipe.deleteMany({});
    expect(await deck(me._id)).toEqual([]);
    expect(await deck(me._id, "?reset=true")).toEqual([]);
  });
});
