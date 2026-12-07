import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Match, Message, User } from "../src/models";
import { app, bearer, resetDb, seedProfiledUser, startDb, stopDb } from "./helpers";
import {
  closeAllSockets,
  connect,
  emitAck,
  makeMatch,
  makePair,
  recorder,
  sleep,
  startChatServer,
  tokenFor,
  waitFor,
  type TestServer,
} from "./chatHelpers";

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
beforeEach(resetDb);
afterEach(closeAllSockets);

interface Ack {
  ok: boolean;
  error?: { code: string; message: string; details?: unknown };
  message?: Record<string, unknown>;
  count?: number;
}
interface Msg {
  id: string;
  matchId: string;
  senderId: string;
  receiverId: string;
  text: string;
  readAt: string | null;
  clientId?: string;
}

describe("connection auth", () => {
  const refuse = (token?: string) =>
    connect(server.port, token).then(
      () => {
        throw new Error("connection was accepted");
      },
      (err: Error & { data?: { code?: string } }) => err,
    );

  it("rejects a connection without a token", async () => {
    const err = await refuse();
    expect(err.message).toMatch(/missing access token/i);
    expect(err.data?.code).toBe("UNAUTHORIZED");
  });

  it("rejects garbage, expired, wrong-secret and refresh-type tokens", async () => {
    const u = await seedProfiledUser();
    const id = String(u._id);
    const secret = process.env.JWT_ACCESS_SECRET!;
    const bad = [
      "not.a.jwt",
      jwt.sign({ sub: id, typ: "access" }, secret, { expiresIn: -10 }),
      jwt.sign({ sub: id, typ: "access" }, "x".repeat(40), { expiresIn: 60 }),
      jwt.sign({ sub: id, typ: "refresh" }, secret, { expiresIn: 60 }),
    ];
    for (const token of bad) expect((await refuse(token)).data?.code).toBe("UNAUTHORIZED");
  });

  it("rejects a valid token for a soft-deleted account", async () => {
    const u = await seedProfiledUser();
    await User.updateOne({ _id: u._id }, { deletedAt: new Date() });
    expect((await refuse(tokenFor(String(u._id)))).message).toMatch(/account unavailable/i);
  });

  it("accepts a valid token, sets userId and auto-joins user:<id>", async () => {
    const { a } = await makePair();
    const socket = await connect(server.port, a.token);
    expect(socket.connected).toBe(true);
    const inRoom = await server.io.in(`user:${a.id}`).fetchSockets();
    expect(inRoom).toHaveLength(1);
    expect(inRoom[0].data.userId).toBe(a.id);
  });

  it("supports disconnect and reconnect with a fresh socket", async () => {
    const { a } = await makePair();
    const first = await connect(server.port, a.token);
    first.close();
    await sleep(50);
    expect(await server.io.in(`user:${a.id}`).fetchSockets()).toHaveLength(0);
    const second = await connect(server.port, a.token);
    expect(second.connected).toBe(true);
    expect(await server.io.in(`user:${a.id}`).fetchSockets()).toHaveLength(1);
  });
});

describe("websocket Origin policy", () => {
  const tokenOf = async () => tokenFor(String((await makePair()).a._id));

  it("accepts the Origin React Native sends on Android: the server's own origin (same-origin)", async () => {
    const token = await tokenOf();
    const s = await connect(server.port, token, `http://127.0.0.1:${server.port}`);
    expect(s.connected).toBe(true);
  });

  it("accepts no Origin (iOS RN, node clients) and origins listed in ALLOWED_ORIGINS (Expo web)", async () => {
    const token = await tokenOf();
    expect((await connect(server.port, token)).connected).toBe(true);
    expect((await connect(server.port, token, "http://localhost:8081")).connected).toBe(true);
  });

  it("still rejects foreign browser origins, a same-host different-port origin and malformed origins", async () => {
    const token = await tokenOf();
    for (const origin of [
      "https://evil.example",
      `http://127.0.0.1:${server.port + 1}`,
      "http://localhost:3000",
      "not a url",
    ]) {
      const err = await connect(server.port, token, origin).then(
        () => null,
        (e: Error) => e,
      );
      expect(err, `origin ${origin} should be rejected`).not.toBeNull();
    }
  });
});

describe("joinRoom", () => {
  it("lets a participant of an active match join, and leave", async () => {
    const { a, match } = await makePair();
    const s = await connect(server.port, a.token);
    expect(await emitAck<Ack>(s, "joinRoom", { matchId: match.id })).toEqual({ ok: true });
    expect(await server.io.in(`room:${match.id}`).fetchSockets()).toHaveLength(1);
    expect(await emitAck<Ack>(s, "leaveRoom", { matchId: match.id })).toEqual({ ok: true });
    expect(await server.io.in(`room:${match.id}`).fetchSockets()).toHaveLength(0);
  });

  it("rejects a non-participant, an unknown match and an unmatched match; no room is joined", async () => {
    const { match, a, b } = await makePair();
    const outsider = await seedProfiledUser();
    const s = await connect(server.port, tokenFor(String(outsider._id)));
    const res = await emitAck<Ack>(s, "joinRoom", { matchId: match.id });
    expect(res.ok).toBe(false);
    expect(res.error?.code).toBe("NOT_FOUND");
    expect(await server.io.in(`room:${match.id}`).fetchSockets()).toHaveLength(0);

    expect((await emitAck<Ack>(s, "joinRoom", { matchId: "0".repeat(24) })).ok).toBe(false);

    const ended = await makeMatch(a._id, (await seedProfiledUser())._id, "unmatched");
    const sa = await connect(server.port, a.token);
    expect((await emitAck<Ack>(sa, "joinRoom", { matchId: ended.id })).ok).toBe(false);
    void b;
  });

  it("rejects malformed payloads with VALIDATION_ERROR and survives a missing ack callback", async () => {
    const { a, match } = await makePair();
    const s = await connect(server.port, a.token);
    const res = await emitAck<Ack>(s, "joinRoom", { matchId: "nope" });
    expect(res.error?.code).toBe("VALIDATION_ERROR");
    s.emit("joinRoom", { matchId: match.id }); // no ack
    s.emit("joinRoom", null);
    s.emit("sendMessage", undefined);
    await sleep(100);
    expect(s.connected).toBe(true);
    expect(await server.io.in(`room:${match.id}`).fetchSockets()).toHaveLength(1);
  });
});

describe("sendMessage", () => {
  it("persists the message, updates the match, acks, and delivers in real time exactly once", async () => {
    const { a, b, match } = await makePair();
    const sa = await connect(server.port, a.token);
    const sb = await connect(server.port, b.token);
    await emitAck(sa, "joinRoom", { matchId: match.id });
    await emitAck(sb, "joinRoom", { matchId: match.id }); // receiver is in the room AND its user room
    const gotB = recorder<Msg>(sb, "newMessage");
    const gotA = recorder<Msg>(sa, "newMessage");

    const ack = await emitAck<Ack>(sa, "sendMessage", {
      matchId: match.id,
      text: "  hello Bea  ",
      clientId: "c-1",
    });
    expect(ack.ok).toBe(true);
    expect(ack.message).toMatchObject({
      matchId: match.id,
      senderId: a.id,
      receiverId: b.id,
      text: "hello Bea",
      readAt: null,
      clientId: "c-1",
    });
    await sleep(150);

    // persistence
    const docs = await Message.find({ matchId: match.id }).lean();
    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({ text: "hello Bea" });
    expect(String(docs[0].senderId)).toBe(a.id);
    expect(String(docs[0].receiverId)).toBe(b.id);
    expect(docs[0].readAt ?? null).toBeNull();
    // match bookkeeping
    const m = await Match.findById(match.id).lean();
    expect(m?.lastMessagePreview).toBe("hello Bea");
    expect(m?.lastMessageAt?.toISOString()).toBe(docs[0].createdAt.toISOString());
    // delivery: once to the receiver (in room + user room), once to the sender (room + user room)
    expect(gotB).toHaveLength(1);
    expect(gotB[0]).toMatchObject({ id: ack.message?.id, text: "hello Bea", clientId: "c-1" });
    expect(gotA).toHaveLength(1);
  });

  it("reaches the receiver through user:<id> when they have not joined the room (chat list)", async () => {
    const { a, b, match } = await makePair();
    const sa = await connect(server.port, a.token);
    const sb = await connect(server.port, b.token); // never joins room:<match>
    const incoming = waitFor<Msg>(sb, "newMessage");
    await emitAck(sa, "sendMessage", { matchId: match.id, text: "ping" });
    expect((await incoming).text).toBe("ping");
  });

  it("delivers to the sender's other devices and never to an outsider", async () => {
    const { a, b, match } = await makePair();
    const outsider = await seedProfiledUser();
    const phone = await connect(server.port, a.token);
    const tablet = await connect(server.port, a.token);
    const sb = await connect(server.port, b.token);
    const so = await connect(server.port, tokenFor(String(outsider._id)));
    await emitAck(so, "joinRoom", { matchId: match.id }); // rejected
    const seenOutsider = recorder(so, "newMessage");
    const onTablet = waitFor<Msg>(tablet, "newMessage");
    await emitAck(phone, "sendMessage", { matchId: match.id, text: "multi-device" });
    expect((await onTablet).text).toBe("multi-device");
    await sleep(150);
    expect(seenOutsider).toHaveLength(0);
    void sb;
  });

  it("rejects invalid payloads and persists nothing", async () => {
    const { a, match } = await makePair();
    const s = await connect(server.port, a.token);
    const cases: unknown[] = [
      { matchId: match.id, text: "" },
      { matchId: match.id, text: "   " },
      { matchId: match.id, text: "x".repeat(2001) },
      { matchId: "bad", text: "hi" },
      { text: "no match id" },
      "just a string",
      null,
    ];
    for (const payload of cases) {
      const res = await emitAck<Ack>(s, "sendMessage", payload);
      expect(res.ok, JSON.stringify(payload)?.slice(0, 40)).toBe(false);
      expect(res.error?.code).toBe("VALIDATION_ERROR");
    }
    expect(await Message.countDocuments()).toBe(0);
    // exactly 2000 characters is fine
    expect(
      (await emitAck<Ack>(s, "sendMessage", { matchId: match.id, text: "y".repeat(2000) })).ok,
    ).toBe(true);
  });

  it("refuses to send into someone else's or an unmatched match", async () => {
    const { match, a } = await makePair();
    const outsider = await seedProfiledUser();
    const so = await connect(server.port, tokenFor(String(outsider._id)));
    const res = await emitAck<Ack>(so, "sendMessage", { matchId: match.id, text: "intruder" });
    expect(res.ok).toBe(false);
    expect(res.error?.code).toBe("NOT_FOUND");
    await Match.updateOne({ _id: match._id }, { status: "unmatched" });
    const sa = await connect(server.port, a.token);
    expect((await emitAck<Ack>(sa, "sendMessage", { matchId: match.id, text: "late" })).ok).toBe(
      false,
    );
    expect(await Message.countDocuments()).toBe(0);
  });

  it("keeps lastMessageAt monotonic and previews flattened under rapid sends", async () => {
    const { a, match } = await makePair();
    const s = await connect(server.port, a.token);
    const acks = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        emitAck<Ack>(s, "sendMessage", { matchId: match.id, text: `msg ${i}\nline two` }),
      ),
    );
    expect(acks.every((r) => r.ok)).toBe(true);
    const newest = (
      await Message.find({ matchId: match.id }).sort({ createdAt: -1, _id: -1 }).limit(1).lean()
    )[0];
    const m = await Match.findById(match.id).lean();
    expect(m?.lastMessageAt?.getTime()).toBe(newest.createdAt.getTime());
    expect(m?.lastMessagePreview).toMatch(/^msg \d line two$/);
  });
});

describe("markAsRead", () => {
  it("marks the other user's messages read, notifies the sender in real time and updates history/unread counts", async () => {
    const { a, b, match } = await makePair();
    const sa = await connect(server.port, a.token);
    const sb = await connect(server.port, b.token);
    await emitAck(sa, "joinRoom", { matchId: match.id });
    await emitAck(sb, "joinRoom", { matchId: match.id });
    const sent: string[] = [];
    for (const text of ["one", "two", "three"])
      sent.push(
        String((await emitAck<Ack>(sa, "sendMessage", { matchId: match.id, text })).message?.id),
      );
    expect((await request(app).get("/api/v1/matches").set(b.h)).body.matches[0].unreadCount).toBe(
      3,
    );

    const readEvents = recorder<{
      matchId: string;
      readerId: string;
      messageIds: string[];
      readAt: string;
    }>(sa, "messagesRead");
    const res = await emitAck<Ack>(sb, "markAsRead", { matchId: match.id });
    expect(res).toEqual({ ok: true, count: 3 });
    await sleep(150);

    expect(readEvents).toHaveLength(1); // room + user room, still one event
    expect(readEvents[0]).toMatchObject({ matchId: match.id, readerId: b.id });
    expect([...readEvents[0].messageIds].sort()).toEqual([...sent].sort());
    const docs = await Message.find({ matchId: match.id }).lean();
    expect(docs.every((d) => d.readAt instanceof Date)).toBe(true);
    expect(docs[0].readAt?.toISOString()).toBe(readEvents[0].readAt);
    const history = await request(app).get(`/api/v1/matches/${match.id}/messages`).set(a.h);
    expect(history.body.messages.every((m: Msg) => m.readAt === readEvents[0].readAt)).toBe(true);
    expect((await request(app).get("/api/v1/matches").set(b.h)).body.matches[0].unreadCount).toBe(
      0,
    );
  });

  it("is idempotent: a second call reads 0 and emits nothing", async () => {
    const { a, b, match } = await makePair();
    const sa = await connect(server.port, a.token);
    const sb = await connect(server.port, b.token);
    await emitAck(sa, "sendMessage", { matchId: match.id, text: "hi" });
    expect((await emitAck<Ack>(sb, "markAsRead", { matchId: match.id })).count).toBe(1);
    const again = recorder(sa, "messagesRead");
    expect(await emitAck<Ack>(sb, "markAsRead", { matchId: match.id })).toEqual({
      ok: true,
      count: 0,
    });
    await sleep(150);
    expect(again).toHaveLength(0);
  });

  it("never marks a user's own sent messages as read, and only touches the given match", async () => {
    const { a, b, match } = await makePair();
    const c = await seedProfiledUser({ gender: "female", interestedIn: ["male"] });
    const otherMatch = await makeMatch(a._id, c._id);
    const sa = await connect(server.port, a.token);
    const sb = await connect(server.port, b.token);
    await emitAck(sa, "sendMessage", { matchId: match.id, text: "from a" });
    await emitAck(sb, "sendMessage", { matchId: match.id, text: "from b" });
    await Message.create({
      matchId: otherMatch._id,
      senderId: c._id,
      receiverId: a._id,
      text: "other chat",
    });
    expect((await emitAck<Ack>(sa, "markAsRead", { matchId: match.id })).count).toBe(1); // only "from b"
    const fromA = await Message.findOne({ text: "from a" }).lean();
    expect(fromA?.readAt ?? null).toBeNull();
    expect((await Message.findOne({ text: "other chat" }).lean())?.readAt ?? null).toBeNull();
  });

  it("rejects non-participants and malformed payloads", async () => {
    const { match } = await makePair();
    const outsider = await seedProfiledUser();
    const so = await connect(server.port, tokenFor(String(outsider._id)));
    expect((await emitAck<Ack>(so, "markAsRead", { matchId: match.id })).error?.code).toBe(
      "NOT_FOUND",
    );
    expect((await emitAck<Ack>(so, "markAsRead", { matchId: "x" })).error?.code).toBe(
      "VALIDATION_ERROR",
    );
  });
});

describe("account deletion", () => {
  it("disconnects the deleted user's live sockets", async () => {
    const { a, b } = await makePair();
    const sb = await connect(server.port, b.token);
    const gone = new Promise<string>((resolve) => sb.once("disconnect", resolve));
    expect((await request(app).delete("/api/v1/me").set(bearer(b.token))).status).toBe(204);
    expect(await gone).toBe("io server disconnect");
    // and the other participant can no longer message the deleted user (match is unmatched)
    const sa = await connect(server.port, a.token);
    const m = await Match.findOne().lean();
    expect(
      (await emitAck<Ack>(sa, "sendMessage", { matchId: String(m?._id), text: "anyone?" })).ok,
    ).toBe(false);
  });
});
