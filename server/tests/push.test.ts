import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Match, User } from "../src/models";
import { app, bearer, registerUser, resetDb, seedProfiledUser, startDb, stopDb } from "./helpers";
import {
  closeAllSockets,
  connect,
  emitAck,
  makeMatch,
  makePair,
  sleep,
  startChatServer,
  tokenFor,
  waitFor,
  type TestServer,
} from "./chatHelpers";

// The real Expo service is never contacted: only what pushService touches is replaced.
const h = vi.hoisted(() => ({ send: vi.fn(), ctor: vi.fn() }));
vi.mock("expo-server-sdk", () => {
  class Expo {
    static isExpoPushToken(t: unknown) {
      return typeof t === "string" && /^Expo(nent)?PushToken\[[\w-]+\]$/.test(t);
    }
    constructor(opts?: unknown) {
      h.ctor(opts);
    }
    chunkPushNotifications(messages: unknown[]) {
      const chunks: unknown[][] = [];
      for (let i = 0; i < messages.length; i += 100) chunks.push(messages.slice(i, i + 100));
      return chunks;
    }
    sendPushNotificationsAsync = h.send;
  }
  return { Expo };
});

interface Sent {
  to: string;
  title: string;
  body: string;
  data: { type: string; matchId: string; mode?: string };
}
const sentMessages = (): Sent[] => h.send.mock.calls.flatMap((c) => c[0] as Sent[]);
const okTickets = (msgs: unknown[]) => msgs.map((_, i) => ({ status: "ok", id: `ticket-${i}` }));

const TOKEN_A = "ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]";
const TOKEN_B = "ExponentPushToken[bbbbbbbbbbbbbbbbbbbbbb]";
const MALE = { gender: "male", interestedIn: ["female"], displayName: "Alex" };
const FEMALE = { gender: "female", interestedIn: ["male"], displayName: "Bea" };

const tokenOf = async (userId: string) =>
  (await User.findById(userId).select("+pushToken").lean())?.pushToken;
const setToken = (userId: string, token: string) =>
  User.updateOne({ _id: userId }, { $set: { pushToken: token } });
const post = (jwt: string, token: unknown) =>
  request(app).post("/api/v1/users/push-token").set(bearer(jwt)).send({ token });
const del = (jwt: string, body?: object) =>
  request(app)
    .delete("/api/v1/users/push-token")
    .set(bearer(jwt))
    .send(body as object);
const swipe = (jwt: string, targetUserId: string, direction: "left" | "right" = "right") =>
  request(app).post("/api/v1/swipes").set(bearer(jwt)).send({ targetUserId, direction });

let server: TestServer;
beforeAll(async () => {
  await startDb();
  server = await startChatServer();
});
afterAll(async () => {
  closeAllSockets();
  await server.close();
  await stopDb();
});
beforeEach(async () => {
  await resetDb();
  h.send.mockReset();
  h.send.mockImplementation(async (msgs: unknown[]) => okTickets(msgs));
});
afterEach(closeAllSockets);

describe("POST/DELETE /api/v1/users/push-token", () => {
  it("requires authentication", async () => {
    expect(
      (await request(app).post("/api/v1/users/push-token").send({ token: TOKEN_A })).status,
    ).toBe(401);
    expect((await request(app).delete("/api/v1/users/push-token")).status).toBe(401);
  });

  it("stores a valid Expo token for the caller and replaces it on re-registration", async () => {
    const u = await registerUser();
    expect((await post(u.tokens.accessToken, TOKEN_A)).status).toBe(204);
    expect(await tokenOf(u.userId)).toBe(TOKEN_A);
    expect((await post(u.tokens.accessToken, TOKEN_B)).status).toBe(204);
    expect(await tokenOf(u.userId)).toBe(TOKEN_B);
  });

  it.each([
    ["not an Expo token", "fcm:APA91bH-not-expo"],
    ["a plain string", "hello"],
    ["Expo-looking but malformed", "ExponentPushToken[]"],
  ])("rejects %s with 400 and stores nothing", async (_label, token) => {
    const u = await registerUser();
    const res = await post(u.tokens.accessToken, token);
    expect(res.status).toBe(400);
    expect(await tokenOf(u.userId)).toBeUndefined();
  });

  it.each([
    ["missing", undefined],
    ["a number", 42],
    ["empty", ""],
    ["too long", "x".repeat(201)],
  ])("rejects a token that is %s with the standard validation error", async (_label, token) => {
    const u = await registerUser();
    const res = await post(u.tokens.accessToken, token);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("a token has one owner: registering it on a shared device removes it from the previous user", async () => {
    const first = await registerUser();
    const second = await registerUser();
    await post(first.tokens.accessToken, TOKEN_A);
    await post(second.tokens.accessToken, TOKEN_A);
    expect(await tokenOf(first.userId)).toBeUndefined();
    expect(await tokenOf(second.userId)).toBe(TOKEN_A);
  });

  it("DELETE clears the token, is idempotent, and works without a body", async () => {
    const u = await registerUser();
    await post(u.tokens.accessToken, TOKEN_A);
    expect((await del(u.tokens.accessToken)).status).toBe(204);
    expect(await tokenOf(u.userId)).toBeUndefined();
    expect((await del(u.tokens.accessToken)).status).toBe(204);
  });

  it("DELETE with a token only clears that device's token", async () => {
    const u = await registerUser();
    await post(u.tokens.accessToken, TOKEN_B); // the user's newest device
    expect((await del(u.tokens.accessToken, { token: TOKEN_A })).status).toBe(204); // older device logs out
    expect(await tokenOf(u.userId)).toBe(TOKEN_B);
    await del(u.tokens.accessToken, { token: TOKEN_B });
    expect(await tokenOf(u.userId)).toBeUndefined();
  });

  it("never leaks the token: not in /me, the profile, the data export or auth responses", async () => {
    const u = await registerUser();
    await post(u.tokens.accessToken, TOKEN_A);
    const jwt = u.tokens.accessToken;
    const bodies = [
      (await request(app).get("/api/v1/me").set(bearer(jwt))).text,
      (await request(app).get("/api/v1/me/data-export").set(bearer(jwt))).text,
      (await request(app).get("/api/v1/profile/me").set(bearer(jwt))).text,
      JSON.stringify(
        (await User.findById(u.userId).lean())?.pushToken ?? "not selected by default",
      ),
    ];
    for (const b of bodies) expect(b).not.toContain("PushToken[");
  });

  it("deleting the account removes the token", async () => {
    const u = await registerUser();
    await post(u.tokens.accessToken, TOKEN_A);
    expect((await request(app).delete("/api/v1/me").set(bearer(u.tokens.accessToken))).status).toBe(
      204,
    );
    expect(await tokenOf(u.userId)).toBeUndefined();
  });
});

describe("match notifications", () => {
  const pair = async () => {
    const a = await seedProfiledUser(MALE);
    const b = await seedProfiledUser(FEMALE);
    return { a, b, ja: tokenFor(String(a._id)), jb: tokenFor(String(b._id)) };
  };

  it("a mutual right swipe notifies BOTH users with the other's name and the matchId", async () => {
    const { a, b, ja, jb } = await pair();
    await setToken(String(a._id), TOKEN_A);
    await setToken(String(b._id), TOKEN_B);
    expect((await swipe(ja, String(b._id))).body.isMatch).toBe(false);
    const res = await swipe(jb, String(a._id));
    expect(res.body.isMatch).toBe(true);
    await vi.waitFor(() => expect(sentMessages()).toHaveLength(2));

    const byTo = Object.fromEntries(sentMessages().map((m) => [m.to, m]));
    expect(byTo[TOKEN_A]).toMatchObject({
      title: "It's a Match!",
      body: "You matched with Bea in Friends Mode!",
      data: { type: "match", matchId: res.body.matchId, mode: "friends" },
    });
    expect(byTo[TOKEN_B]).toMatchObject({
      title: "It's a Match!",
      body: "You matched with Alex in Friends Mode!",
      data: { type: "match", matchId: res.body.matchId, mode: "friends" },
    });
  });

  it("names the mode in the text and carries it in the data (dating)", async () => {
    const a = await seedProfiledUser({ ...MALE, mode: "dating" });
    const b = await seedProfiledUser({ ...FEMALE, mode: "dating" });
    await setToken(String(a._id), TOKEN_A);
    await setToken(String(b._id), TOKEN_B);
    await swipe(tokenFor(String(a._id)), String(b._id));
    const res = await swipe(tokenFor(String(b._id)), String(a._id));
    await vi.waitFor(() => expect(sentMessages()).toHaveLength(2));
    const byTo = Object.fromEntries(sentMessages().map((m) => [m.to, m]));
    expect(byTo[TOKEN_A]).toMatchObject({
      title: "It's a Match!",
      body: "You matched with Bea in Dating Mode!",
      data: { type: "match", matchId: res.body.matchId, mode: "dating" },
    });
    expect(byTo[TOKEN_B]).toMatchObject({
      body: "You matched with Alex in Dating Mode!",
      data: { type: "match", matchId: res.body.matchId, mode: "dating" },
    });
  });

  it("no notification for a one-sided like, a pass, or a pass after a like", async () => {
    const { a, b, ja, jb } = await pair();
    await setToken(String(a._id), TOKEN_A);
    await setToken(String(b._id), TOKEN_B);
    await swipe(ja, String(b._id), "right");
    await sleep(150);
    expect(h.send).not.toHaveBeenCalled();
    await swipe(jb, String(a._id), "left"); // b passes: still no match
    await sleep(150);
    expect(h.send).not.toHaveBeenCalled();
    expect(await Match.countDocuments()).toBe(0);
  });

  it("only users with a registered token get one", async () => {
    const { a, b, ja, jb } = await pair();
    await setToken(String(a._id), TOKEN_A); // b never registered
    await swipe(ja, String(b._id));
    await swipe(jb, String(a._id));
    await vi.waitFor(() => expect(sentMessages()).toHaveLength(1));
    expect(sentMessages()[0]!.to).toBe(TOKEN_A);
  });

  it("simultaneous mutual swipes notify once per person, not once per request (15 trials)", async () => {
    for (let trial = 0; trial < 15; trial++) {
      h.send.mockClear();
      await Promise.all([User.deleteMany({}), Match.deleteMany({})]);
      const { a, b, ja, jb } = await pair();
      await setToken(String(a._id), TOKEN_A);
      await setToken(String(b._id), TOKEN_B);
      await Promise.all([swipe(ja, String(b._id)), swipe(jb, String(a._id))]);
      await vi.waitFor(() => expect(sentMessages().length).toBeGreaterThanOrEqual(2));
      await sleep(60); // a duplicate would arrive about now
      expect(sentMessages()).toHaveLength(2);
      expect(new Set(sentMessages().map((m) => m.to))).toEqual(new Set([TOKEN_A, TOKEN_B]));
    }
  });

  it("a failing push service never breaks the swipe", async () => {
    const { a, b, ja, jb } = await pair();
    await setToken(String(a._id), TOKEN_A);
    h.send.mockRejectedValue(new Error("expo is down"));
    await swipe(ja, String(b._id));
    const res = await swipe(jb, String(a._id));
    expect(res.status).toBe(201);
    expect(res.body.isMatch).toBe(true);
    expect(await Match.countDocuments()).toBe(1);
  });

  it("DeviceNotRegistered clears only that user's token; other errors keep it", async () => {
    const { a, b, ja, jb } = await pair();
    await setToken(String(a._id), TOKEN_A);
    await setToken(String(b._id), TOKEN_B);
    h.send.mockImplementation(async (msgs: Sent[]) =>
      msgs.map((m) =>
        m.to === TOKEN_A
          ? { status: "error", message: "gone", details: { error: "DeviceNotRegistered" } }
          : { status: "error", message: "slow down", details: { error: "MessageRateExceeded" } },
      ),
    );
    await swipe(ja, String(b._id));
    await swipe(jb, String(a._id));
    await vi.waitFor(async () => expect(await tokenOf(String(a._id))).toBeUndefined());
    expect(await tokenOf(String(b._id))).toBe(TOKEN_B);
  });

  it("DeviceNotRegistered does not wipe a token the user registered in the meantime", async () => {
    const { a, b, ja, jb } = await pair();
    await setToken(String(a._id), TOKEN_A);
    h.send.mockImplementation(async (msgs: Sent[]) => {
      await setToken(String(a._id), "ExponentPushToken[newdevicenewdevice]"); // user re-registers while we send
      return msgs.map(() => ({ status: "error", details: { error: "DeviceNotRegistered" } }));
    });
    await swipe(ja, String(b._id));
    await swipe(jb, String(a._id));
    await vi.waitFor(() => expect(h.send).toHaveBeenCalled());
    await sleep(100);
    expect(await tokenOf(String(a._id))).toBe("ExponentPushToken[newdevicenewdevice]");
  });
});

describe("chat notifications carry the match's mode", () => {
  it("a dating match's chat push says dating, and keeps saying it after the receiver switches to friends", async () => {
    const a = await seedProfiledUser({ ...MALE, mode: "dating" });
    const b = await seedProfiledUser({ ...FEMALE, mode: "dating" });
    const match = await makeMatch(a._id, b._id, "active", "dating");
    await setToken(String(b._id), TOKEN_B);
    await request(app)
      .put("/api/v1/profile/me")
      .set(bearer(tokenFor(String(b._id))))
      .send({ mode: "friends" });
    const sa = await connect(server.port, tokenFor(String(a._id)));
    expect(
      (await emitAck<{ ok: boolean }>(sa, "sendMessage", { matchId: match.id, text: "hi" })).ok,
    ).toBe(true);
    await vi.waitFor(() => expect(sentMessages()).toHaveLength(1));
    expect(sentMessages()[0]!.data).toEqual({ type: "chat", matchId: match.id, mode: "dating" });
  });
});

describe("chat notifications (only when the receiver is outside room:<matchId>)", () => {
  interface Ack {
    ok: boolean;
  }
  const say = (socket: Awaited<ReturnType<typeof connect>>, matchId: string, text: string) =>
    emitAck<Ack>(socket, "sendMessage", { matchId, text });

  it("pushes when the receiver is offline, with the sender's name, a preview and the matchId", async () => {
    const { a, b, match } = await makePair();
    await setToken(b.id, TOKEN_B);
    const sa = await connect(server.port, a.token);
    expect((await say(sa, match.id, "Free for coffee tomorrow?")).ok).toBe(true);
    await vi.waitFor(() => expect(sentMessages()).toHaveLength(1));
    expect(sentMessages()[0]).toMatchObject({
      to: TOKEN_B,
      title: "Alex",
      body: "Free for coffee tomorrow?",
      data: { type: "chat", matchId: match.id, mode: "friends" },
    });
  });

  it("pushes when the receiver is connected but has NOT joined this chat room (e.g. on the chat list)", async () => {
    const { a, b, match } = await makePair();
    await setToken(b.id, TOKEN_B);
    const sa = await connect(server.port, a.token);
    const sb = await connect(server.port, b.token);
    const delivered = waitFor(sb, "newMessage");
    await say(sa, match.id, "hello");
    await delivered; // live over the socket, and a push as well
    await vi.waitFor(() => expect(sentMessages()).toHaveLength(1));
  });

  it("is suppressed while the receiver is inside the room, and resumes once they leave", async () => {
    const { a, b, match } = await makePair();
    await setToken(b.id, TOKEN_B);
    const sa = await connect(server.port, a.token);
    const sb = await connect(server.port, b.token);
    expect((await emitAck<Ack>(sb, "joinRoom", { matchId: match.id })).ok).toBe(true);

    await say(sa, match.id, "while you are looking");
    await sleep(200); // a push, if any, would have been sent by now
    expect(h.send).not.toHaveBeenCalled();

    await emitAck<Ack>(sb, "leaveRoom", { matchId: match.id });
    await say(sa, match.id, "after you left");
    await vi.waitFor(() => expect(sentMessages()).toHaveLength(1)); // positive control: the harness can see pushes
    expect(sentMessages()[0]!.body).toBe("after you left");
  });

  it("is suppressed on any of the receiver's sockets being in the room (two devices)", async () => {
    const { a, b, match } = await makePair();
    await setToken(b.id, TOKEN_B);
    const sa = await connect(server.port, a.token);
    const phone = await connect(server.port, b.token);
    const tablet = await connect(server.port, b.token);
    await emitAck<Ack>(tablet, "joinRoom", { matchId: match.id }); // phone is idle, tablet has the chat open
    await say(sa, match.id, "hi");
    await sleep(200);
    expect(h.send).not.toHaveBeenCalled();
    expect(phone.connected).toBe(true);
  });

  it("the SENDER being in the room does not count as the receiver being present", async () => {
    const { a, b, match } = await makePair();
    await setToken(b.id, TOKEN_B);
    const sa = await connect(server.port, a.token);
    await emitAck<Ack>(sa, "joinRoom", { matchId: match.id });
    await say(sa, match.id, "anyone there?");
    await vi.waitFor(() => expect(sentMessages()).toHaveLength(1));
  });

  it("the receiver being in a DIFFERENT match's room does not suppress", async () => {
    const { a, b, match } = await makePair();
    const c = await seedProfiledUser({
      gender: "male",
      interestedIn: ["female"],
      displayName: "Cam",
    });
    const other = await makeMatch(c._id, b._id);
    await setToken(b.id, TOKEN_B);
    const sa = await connect(server.port, a.token);
    const sb = await connect(server.port, b.token);
    await emitAck<Ack>(sb, "joinRoom", { matchId: other.id });
    await say(sa, match.id, "psst");
    await vi.waitFor(() => expect(sentMessages()).toHaveLength(1));
    expect(sentMessages()[0]!.data.matchId).toBe(match.id);
  });

  it("sends nothing when the receiver has no token", async () => {
    const { a, match } = await makePair();
    const sa = await connect(server.port, a.token);
    expect((await say(sa, match.id, "hello?")).ok).toBe(true);
    await sleep(200);
    expect(h.send).not.toHaveBeenCalled();
  });

  it("previews are one line and at most 100 characters", async () => {
    const { a, b, match } = await makePair();
    await setToken(b.id, TOKEN_B);
    const sa = await connect(server.port, a.token);
    await say(sa, match.id, `line one\n\n   line   two ${"x".repeat(300)}`);
    await vi.waitFor(() => expect(sentMessages()).toHaveLength(1));
    const { body } = sentMessages()[0]!;
    expect(body).not.toMatch(/\n/);
    expect(body.startsWith("line one line two x")).toBe(true);
    expect(body).toHaveLength(100);
    expect(body.endsWith("\u2026")).toBe(true);
  });

  it("a failing push service never fails or delays the message", async () => {
    const { a, b, match } = await makePair();
    await setToken(b.id, TOKEN_B);
    h.send.mockRejectedValue(new Error("expo is down"));
    const sa = await connect(server.port, a.token);
    const sb = await connect(server.port, b.token);
    const delivered = waitFor<{ text: string }>(sb, "newMessage");
    const ack = await say(sa, match.id, "still delivered");
    expect(ack.ok).toBe(true);
    expect((await delivered).text).toBe("still delivered");
  });
});
