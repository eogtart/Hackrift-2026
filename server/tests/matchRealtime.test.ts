import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Match } from "../src/models";
import { app, bearer, resetDb, seedProfiledUser, startDb, stopDb } from "./helpers";
import {
  closeAllSockets,
  connect,
  recorder,
  sleep,
  startChatServer,
  tokenFor,
  waitFor,
  type TestServer,
} from "./chatHelpers";

interface NewMatch {
  matchId: string;
  partner: { userId: string; displayName: string; photo?: string; university?: string };
}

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
afterEach(() => {
  closeAllSockets();
  vi.restoreAllMocks();
});

const swipe = (userId: string, targetUserId: string, direction: "left" | "right" = "right") =>
  request(app)
    .post("/api/v1/swipes")
    .set(bearer(tokenFor(userId)))
    .send({ targetUserId, direction });

async function pair() {
  const a = await seedProfiledUser({
    gender: "male",
    interestedIn: ["female"],
    displayName: "Alex",
    university: "NUS",
    photos: ["https://picsum.photos/seed/alex/400", "https://picsum.photos/seed/alex2/400"],
  });
  const b = await seedProfiledUser({
    gender: "female",
    interestedIn: ["male"],
    displayName: "Bea",
    university: "SMU",
    photos: ["https://picsum.photos/seed/bea/400"],
  });
  return { a, b, aId: String(a._id), bId: String(b._id) };
}

describe("mutual right swipe: realtime newMatch to both users", () => {
  it("sends each person the OTHER person's card, including the one who was not swiping", async () => {
    const { aId, bId } = await pair();
    const sa = await connect(server.port, tokenFor(aId)); // A is just sitting in the app (no room joined)
    const sb = await connect(server.port, tokenFor(bId));
    const gotA = waitFor<NewMatch>(sa, "newMatch");
    const gotB = waitFor<NewMatch>(sb, "newMatch");

    expect((await swipe(aId, bId)).body.isMatch).toBe(false);
    const res = await swipe(bId, aId); // B completes the match
    expect(res.body.isMatch).toBe(true);

    // A (passive) is shown B; B (the swiper) is shown A. First photo only, university included.
    expect(await gotA).toEqual({
      matchId: res.body.matchId,
      mode: "friends", // these two profiles have the default mode
      partner: {
        userId: bId,
        displayName: "Bea",
        photo: "https://picsum.photos/seed/bea/400",
        gender: "female",
        university: "SMU",
      },
    });
    expect(await gotB).toEqual({
      matchId: res.body.matchId,
      mode: "friends",
      partner: {
        userId: aId,
        displayName: "Alex",
        photo: "https://picsum.photos/seed/alex/400",
        gender: "male",
        university: "NUS",
      },
    });
  });

  it("arrives on every device of a user and exactly once per socket", async () => {
    const { aId, bId } = await pair();
    const phone = await connect(server.port, tokenFor(aId));
    const tablet = await connect(server.port, tokenFor(aId));
    const onPhone = recorder<NewMatch>(phone, "newMatch");
    const onTablet = recorder<NewMatch>(tablet, "newMatch");
    await swipe(aId, bId);
    await swipe(bId, aId);
    await vi.waitFor(() => expect(onPhone).toHaveLength(1));
    await sleep(150);
    expect(onPhone).toHaveLength(1);
    expect(onTablet).toHaveLength(1);
    expect(onPhone[0]!.matchId).toBe(onTablet[0]!.matchId);
  });

  it("is emitted to user:<swiper> and user:<target> personal rooms with each counterpart payload", async () => {
    const { aId, bId } = await pair();
    const emitted: { room: string; event: string; payload: NewMatch }[] = [];
    const realTo = server.io.to.bind(server.io);
    vi.spyOn(server.io, "to").mockImplementation(((room: string) => {
      const op = realTo(room);
      const realEmit = (op.emit as unknown as (e: string, p: unknown) => boolean).bind(op);
      vi.spyOn(op, "emit").mockImplementation(((event: string, payload: NewMatch) => {
        emitted.push({ room: String(room), event, payload });
        return realEmit(event, payload);
      }) as never);
      return op;
    }) as never);

    await swipe(aId, bId);
    await swipe(bId, aId);
    await vi.waitFor(() => expect(emitted.filter((e) => e.event === "newMatch")).toHaveLength(2));

    const byRoom = Object.fromEntries(
      emitted.filter((e) => e.event === "newMatch").map((e) => [e.room, e.payload]),
    );
    expect(Object.keys(byRoom).sort()).toEqual([`user:${aId}`, `user:${bId}`].sort());
    expect(byRoom[`user:${bId}`]!.partner).toMatchObject({ userId: aId, displayName: "Alex" }); // swiper gets target's card
    expect(byRoom[`user:${aId}`]!.partner).toMatchObject({ userId: bId, displayName: "Bea" });
    expect(byRoom[`user:${aId}`]!.matchId).toBe(byRoom[`user:${bId}`]!.matchId);
  });

  it("is not sent for a one-sided like, a pass, or a pass after a like", async () => {
    const { aId, bId } = await pair();
    const sa = await connect(server.port, tokenFor(aId));
    const sb = await connect(server.port, tokenFor(bId));
    const onA = recorder<NewMatch>(sa, "newMatch");
    const onB = recorder<NewMatch>(sb, "newMatch");
    await swipe(aId, bId, "right");
    await swipe(bId, aId, "left");
    await sleep(200);
    expect(onA).toHaveLength(0);
    expect(onB).toHaveLength(0);
    expect(await Match.countDocuments()).toBe(0);
  });

  it("nobody else receives it", async () => {
    const { aId, bId } = await pair();
    const c = await seedProfiledUser({
      gender: "male",
      interestedIn: ["female"],
      displayName: "Cam",
    });
    const sc = await connect(server.port, tokenFor(String(c._id)));
    const onC = recorder<NewMatch>(sc, "newMatch");
    await swipe(aId, bId);
    await swipe(bId, aId);
    await sleep(250);
    expect(onC).toHaveLength(0);
  });

  it("simultaneous mutual swipes still announce the match once to each person (10 trials)", async () => {
    for (let trial = 0; trial < 10; trial++) {
      await resetDb();
      const { aId, bId } = await pair();
      const sa = await connect(server.port, tokenFor(aId));
      const sb = await connect(server.port, tokenFor(bId));
      const onA = recorder<NewMatch>(sa, "newMatch");
      const onB = recorder<NewMatch>(sb, "newMatch");
      await Promise.all([swipe(aId, bId), swipe(bId, aId)]);
      await vi.waitFor(() => expect([onA.length, onB.length]).toEqual([1, 1]));
      await sleep(80); // a duplicate would arrive about now
      expect([onA.length, onB.length]).toEqual([1, 1]);
      expect(onA[0]!.matchId).toBe(onB[0]!.matchId);
      sa.close();
      sb.close();
    }
  });

  it("the REST response and the socket event carry the same matchId (the app de-duplicates on it)", async () => {
    const { aId, bId } = await pair();
    const sb = await connect(server.port, tokenFor(bId));
    const gotB = waitFor<NewMatch>(sb, "newMatch");
    await swipe(aId, bId);
    const res = await swipe(bId, aId);
    expect((await gotB).matchId).toBe(res.body.matchId);
    expect(res.body.matchId).toMatch(/^[a-f0-9]{24}$/);
  });

  it("a user who is offline simply misses the event; the match is still created and listed", async () => {
    const { aId, bId } = await pair();
    await swipe(aId, bId);
    const res = await swipe(bId, aId);
    expect(res.body.isMatch).toBe(true);
    const list = await request(app)
      .get("/api/v1/matches")
      .set(bearer(tokenFor(aId)));
    expect(list.body.matches.map((m: { id: string }) => m.id)).toContain(res.body.matchId);
  });
});
