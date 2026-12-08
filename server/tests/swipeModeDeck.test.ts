import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Swipe } from "../src/models";
import { app, bearer, resetDb, seedProfiledUser, startDb, stopDb } from "./helpers";
import { tokenFor } from "./chatHelpers";

beforeAll(startDb);
afterAll(stopDb);
beforeEach(resetDb);

const as = (id: unknown) => bearer(tokenFor(String(id)));
const swipe = (from: unknown, to: unknown, direction: "left" | "right" = "left") =>
  request(app)
    .post("/api/v1/swipes")
    .set(as(from))
    .send({ targetUserId: String(to), direction });
const deckIds = async (id: unknown) =>
  (
    (await request(app).get("/api/v1/swipes/deck").set(as(id))).body.deck as { userId: string }[]
  ).map((c) => c.userId);
const setMode = (id: unknown, mode: "friends" | "dating") =>
  request(app).put("/api/v1/profile/me").set(as(id)).send({ mode });

const pair = async () => ({
  him: await seedProfiledUser({ mode: "friends", gender: "male", interestedIn: ["female"] }),
  her: await seedProfiledUser({ mode: "friends", gender: "female", interestedIn: ["male"] }),
});

describe("swipes are scoped to the mode they were given in", () => {
  it("a friends-mode left swipe does not hide her from his dating deck after both switch", async () => {
    const { him, her } = await pair();
    expect((await swipe(him._id, her._id, "left")).status).toBe(201);
    expect(await deckIds(him._id)).not.toContain(String(her._id)); // still hidden in friends

    await setMode(him._id, "dating");
    await setMode(her._id, "dating");
    expect(await deckIds(him._id)).toContain(String(her._id));
  });

  it("a friends-mode swipe does not block a swipe in dating mode; both are stored", async () => {
    const { him, her } = await pair();
    expect((await swipe(him._id, her._id, "left")).body.swipe.mode).toBe("friends");
    await setMode(him._id, "dating");
    await setMode(her._id, "dating");
    const res = await swipe(him._id, her._id, "right");
    expect(res.status).toBe(201);
    expect(res.body.swipe.mode).toBe("dating");
    expect((await Swipe.find({ swiperId: him._id }).lean()).map((s) => s.mode).sort()).toEqual([
      "dating",
      "friends",
    ]);
  });

  it("still rejects a second swipe on the same person in the same mode", async () => {
    const { him, her } = await pair();
    await swipe(him._id, her._id, "left");
    expect((await swipe(him._id, her._id, "right")).status).toBe(409);
  });

  it("a dating-mode swipe does not hide her from his friends deck", async () => {
    const him = await seedProfiledUser({
      mode: "dating",
      gender: "male",
      interestedIn: ["female"],
    });
    const her = await seedProfiledUser({
      mode: "dating",
      gender: "female",
      interestedIn: ["male"],
    });
    await swipe(him._id, her._id, "left");
    await setMode(him._id, "friends");
    await setMode(her._id, "friends");
    expect(await deckIds(him._id)).toContain(String(her._id));
  });

  it("the unique index is (swiperId, targetId, mode)", async () => {
    const keys = (await Swipe.collection.indexes()).filter((i) => i.unique).map((i) => i.key);
    expect(keys).toContainEqual({ swiperId: 1, targetId: 1, mode: 1 });
    expect(keys).not.toContainEqual({ swiperId: 1, targetId: 1 });
  });
});
