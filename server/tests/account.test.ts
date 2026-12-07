import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Match, Message, Profile, RefreshToken, Swipe, User } from "../src/models";
import {
  app,
  bearer,
  registerUser,
  resetDb,
  seedUser,
  startDb,
  stopDb,
  registerWithProfile,
} from "./helpers";

beforeAll(startDb);
afterAll(stopDb);
beforeEach(resetDb);

describe("PDPA: DELETE /me and GET /me/data-export", () => {
  it("export contains the user's data and no secrets", async () => {
    const { tokens, userId, email } = await registerUser();
    const other = await seedUser();
    await Profile.create({
      userId,
      displayName: "Ann",
      birthDate: new Date("2003-01-01"),
      gender: "female",
      interestedIn: ["male"],
      university: "NUS",
    });
    await Swipe.create({ swiperId: userId, targetId: other._id, direction: "right" });
    const res = await request(app).get("/api/v1/me/data-export").set(bearer(tokens.accessToken));
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(email);
    expect(res.body.profile.displayName).toBe("Ann");
    expect(res.body.swipesMade).toHaveLength(1);
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|argon2|jti|embedding/);
  });

  it("soft-deletes: anonymises, revokes tokens, blocks login, cascades", async () => {
    const { tokens, userId, email } = await registerUser();
    const other = await seedUser();
    await Profile.create({
      userId,
      displayName: "Ann",
      birthDate: new Date("2003-01-01"),
      gender: "female",
      interestedIn: ["male"],
      university: "NUS",
    });
    await Swipe.create({ swiperId: userId, targetId: other._id, direction: "right" });
    await Swipe.create({ swiperId: other._id, targetId: userId, direction: "right" });
    const match = await Match.create({
      userIds: [userId, other._id],
      pairKey: `${userId}_${other._id}`,
    });
    await Message.create({
      matchId: match._id,
      senderId: userId,
      receiverId: other._id,
      text: "hi, my number is 9123 4567",
    });
    await Message.create({
      matchId: match._id,
      senderId: other._id,
      receiverId: userId,
      text: "hello",
    });

    const del = await request(app).delete("/api/v1/me").set(bearer(tokens.accessToken));
    expect(del.status).toBe(204);

    const u = await User.findById(userId).select("+passwordHash").lean();
    expect(u?.deletedAt).toBeInstanceOf(Date);
    expect(u?.email).toBe(`deleted+${userId}@deleted.invalid`);
    expect(u?.deletion?.status).toBe("completed");
    expect(u?.passwordHash.startsWith("$argon2")).toBe(false);

    expect(await RefreshToken.countDocuments({ userId })).toBe(0);
    expect(await Profile.countDocuments({ userId })).toBe(0);
    expect(await Swipe.countDocuments({ $or: [{ swiperId: userId }, { targetId: userId }] })).toBe(
      0,
    );
    expect((await Match.findById(match._id).lean())?.status).toBe("unmatched");
    expect((await Message.find({ senderId: userId }).lean())[0].text).toBe("[deleted]");
    expect((await Message.find({ senderId: other._id }).lean())[0].text).toBe("hello");

    // cannot log in, refresh, or use the old access token; cannot be swiped on
    expect(
      (
        await request(app)
          .post("/api/v1/auth/login")
          .send({ email, password: "correct-horse-battery" })
      ).status,
    ).toBe(401);
    expect(
      (await request(app).post("/api/v1/auth/refresh").send({ refreshToken: tokens.refreshToken }))
        .status,
    ).toBe(401);
    expect((await request(app).get("/api/v1/me").set(bearer(tokens.accessToken))).status).toBe(401);
    const viewer = await registerWithProfile({ gender: "male", interestedIn: ["female"] });
    const swipeDeleted = await request(app)
      .post("/api/v1/swipes")
      .set(bearer(viewer.tokens.accessToken))
      .send({ targetUserId: userId, direction: "right" });
    expect(swipeDeleted.status).toBe(404);
  });

  it("is idempotent, and frees the original email for re-registration", async () => {
    const { tokens, email } = await registerUser();
    expect((await request(app).delete("/api/v1/me").set(bearer(tokens.accessToken))).status).toBe(
      204,
    );
    expect((await request(app).delete("/api/v1/me").set(bearer(tokens.accessToken))).status).toBe(
      204,
    ); // repeat is a no-op
    expect((await registerUser(email)).res.status).toBe(201);
  });
});
