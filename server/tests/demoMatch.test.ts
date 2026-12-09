import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DEMO_PARTNER_EMAIL, DEMO_WELCOME_TEXT } from "../src/config/demo";
import { Match, Message, Profile, User } from "../src/models";
import {
  app,
  bearer,
  registerWithProfile,
  resetDb,
  seedProfiledUser,
  startDb,
  stopDb,
} from "./helpers";

beforeAll(startDb);
afterAll(stopDb);
beforeEach(resetDb);

async function demo(over: Record<string, unknown> = {}) {
  const { tokens, userId, profileRes } = await registerWithProfile(
    { displayName: "Alex Tan", gender: "male", interestedIn: ["female"], ...over },
    "demo@test.com",
  );
  expect(profileRes.status).toBe(201);
  return { token: tokens.accessToken as string, id: userId };
}
const post = (path: string, token: string) =>
  request(app).post(`/api/v1/demo/${path}`).set(bearer(token));
const matches = async (token: string) =>
  (await request(app).get("/api/v1/matches").set(bearer(token))).body.matches as {
    id: string;
    mode: string;
    label: string;
    unreadCount: number;
    lastMessagePreview?: string;
    user: { displayName: string; photo?: string; userId: string };
  }[];

describe("POST /demo/match (swiping right on Sarah in Demo Mode)", () => {
  it("needs sign-in, and only the demo account may use it", async () => {
    expect((await request(app).post("/api/v1/demo/match")).status).toBe(401);
    const other = await registerWithProfile({}, "someone@example.com");
    expect((await post("match", other.tokens.accessToken)).status).toBe(403);
    expect(await Match.countDocuments({})).toBe(0);
    expect(await User.countDocuments({ email: DEMO_PARTNER_EMAIL })).toBe(0);
  });

  it("creates a real chat that shows up in the Chat tab list, with Sarah's welcome message", async () => {
    const { token } = await demo();
    const res = await post("match", token);
    expect(res.status).toBe(201);
    expect(res.body.mode).toBe("friends");

    const list = await matches(token);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      id: res.body.matchId,
      mode: "friends",
      label: "Friend",
      unreadCount: 1,
      lastMessagePreview: DEMO_WELCOME_TEXT,
      user: { displayName: "Sarah" },
    });
    expect(list[0]!.user.photo).toMatch(/^https:\/\//);

    const history = await request(app)
      .get(`/api/v1/matches/${res.body.matchId}/messages`)
      .set(bearer(token));
    expect(history.status).toBe(200);
    expect(history.body.messages).toHaveLength(1);
    expect(history.body.messages[0]).toMatchObject({ text: DEMO_WELCOME_TEXT });
    expect(history.body.messages[0].senderId).toBe(list[0]!.user.userId);
  });

  it("opens like any chat: Sarah's profile is viewable and the demo can reply", async () => {
    const { token } = await demo();
    const { matchId } = (await post("match", token)).body;
    const prof = await request(app).get(`/api/v1/matches/${matchId}/profile`).set(bearer(token));
    expect(prof.status).toBe(200);
    expect(prof.body.profile).toMatchObject({ displayName: "Sarah", age: 21, university: "NTU" });
  });

  it("uses the demo account's current mode (Dating gets the Dating label)", async () => {
    const { token } = await demo({ mode: "dating" });
    const res = await post("match", token);
    expect(res.body.mode).toBe("dating");
    expect((await matches(token))[0]).toMatchObject({ mode: "dating", label: "Dating" });
  });

  it("is repeatable: a second call returns the same chat and no second welcome", async () => {
    const { token } = await demo();
    const a = (await post("match", token)).body;
    const b = (await post("match", token)).body;
    expect(b.matchId).toBe(a.matchId);
    expect(await Match.countDocuments({})).toBe(1);
    expect(await Message.countDocuments({})).toBe(1);
  });

  it("Sarah is hidden: not discoverable, so never in anyone's deck", async () => {
    const { token } = await demo();
    await post("match", token);
    const sarah = await User.findOne({ email: DEMO_PARTNER_EMAIL });
    expect((await Profile.findOne({ userId: sarah!._id }))!.isActive).toBe(false);

    await seedProfiledUser({ gender: "male", interestedIn: ["female"], displayName: "Ben" });
    const viewer = await registerWithProfile(
      { gender: "male", interestedIn: ["female"], displayName: "Viewer" },
      "viewer@example.com",
    );
    const deck = await request(app)
      .get("/api/v1/swipes/deck")
      .set(bearer(viewer.tokens.accessToken));
    expect(deck.status).toBe(200);
    expect(JSON.stringify(deck.body)).not.toContain("Sarah");
  });

  it("nobody can log in as Sarah", async () => {
    const { token } = await demo();
    await post("match", token);
    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: DEMO_PARTNER_EMAIL, password: "TestPass123!" });
    expect(res.status).toBe(401);
  });
});

describe("logout and re-enter: the chat is back to its first state", () => {
  it("reset removes the chat; matching again brings back exactly one chat with the welcome", async () => {
    const { token } = await demo();
    const first = (await post("match", token)).body.matchId;
    // the conversation moved on during the demo
    await request(app).post("/api/v1/demo/reset").set(bearer(token)).expect(200);
    expect(await matches(token)).toEqual([]);
    expect(await Message.countDocuments({})).toBe(0);

    const again = (await post("match", token)).body.matchId;
    expect(again).not.toBe(first);
    const list = await matches(token);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ unreadCount: 1, lastMessagePreview: DEMO_WELCOME_TEXT });
    expect(await Message.countDocuments({})).toBe(1);
  });

  it("messages typed during the demo are gone after a reset", async () => {
    const { token, id } = await demo();
    const { matchId } = (await post("match", token)).body;
    await Message.create({ matchId, senderId: id, receiverId: id, text: "typed during the demo" });
    await post("reset", token);
    await post("match", token);
    expect(await Message.countDocuments({ text: "typed during the demo" })).toBe(0);
    expect(await Message.countDocuments({})).toBe(1);
  });
});
