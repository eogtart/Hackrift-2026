import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as quotaService from "../src/services/swipeQuota.service";
import { setClock } from "../src/utils/clock";
import { nextResetSGT, startOfWeekSGT } from "../src/utils/sgtTime";
import {
  app,
  bearer,
  registerWithProfile,
  resetDb,
  seedProfiledUser,
  startDb,
  stopDb,
} from "./helpers";

const FEMALE = { gender: "female", interestedIn: ["male"] };

beforeAll(startDb);
afterAll(stopDb);
beforeEach(resetDb);
afterEach(() => setClock(null));

async function setup() {
  const { tokens, userId } = await registerWithProfile({
    gender: "male",
    interestedIn: ["female"],
  });
  const targets = await Promise.all([1, 2, 3, 4].map(() => seedProfiledUser(FEMALE)));
  const swipe = (i: number, token = tokens.accessToken, direction: "left" | "right" = "right") =>
    request(app)
      .post("/api/v1/swipes")
      .set(bearer(token))
      .send({ targetUserId: String(targets[i]._id), direction });
  return { tokens, userId, targets, swipe };
}

describe("swipe quota (3 per week, resets Monday 00:00 SGT)", () => {
  it("allows 3 swipes and blocks the 4th with 429", async () => {
    const { swipe } = await setup();
    for (let i = 0; i < 3; i++) {
      const r = await swipe(i);
      expect(r.status).toBe(201);
      expect(r.body.quota.remaining).toBe(2 - i);
    }
    const blocked = await swipe(3);
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe("RATE_LIMITED");
    expect(blocked.body.error.details.resetsAt).toBe(nextResetSGT().toISOString());
  });

  it("is race-safe: 10 parallel swipes yield exactly 3 successes", async () => {
    const { tokens, targets } = await setup();
    const extra = await Promise.all(Array.from({ length: 6 }, () => seedProfiledUser(FEMALE)));
    const all = [...targets, ...extra];
    const results = await Promise.all(
      all.map((t) =>
        request(app)
          .post("/api/v1/swipes")
          .set(bearer(tokens.accessToken))
          .send({ targetUserId: String(t._id), direction: "left" }),
      ),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(3);
    expect(results.filter((r) => r.status === 429)).toHaveLength(all.length - 3);
  });

  it("resets exactly at the Monday 00:00 SGT boundary", async () => {
    const { swipe } = await setup();
    for (let i = 0; i < 3; i++) await swipe(i);
    expect((await swipe(3)).status).toBe(429);

    const reset = nextResetSGT();
    setClock(new Date(reset.getTime() - 1)); // Sunday 23:59:59.999 SGT
    expect((await swipe(3)).status).toBe(429);

    setClock(reset); // Monday 00:00:00.000 SGT
    expect((await swipe(3)).status).toBe(201);
  });

  it("is computed on read: quota endpoint reflects a new week with no job running", async () => {
    const { tokens, swipe } = await setup();
    await swipe(0);
    const before = await request(app).get("/api/v1/swipes/quota").set(bearer(tokens.accessToken));
    expect(before.body).toMatchObject({ used: 1, remaining: 2 });
    setClock(nextResetSGT());
    const after = await request(app).get("/api/v1/swipes/quota").set(bearer(tokens.accessToken));
    expect(after.body).toMatchObject({ used: 0, remaining: 3 });
  });

  it("does not consume quota for invalid requests, self-swipes or duplicates", async () => {
    const { tokens, userId, swipe } = await setup();
    const h = bearer(tokens.accessToken);
    expect(
      (
        await request(app)
          .post("/api/v1/swipes")
          .set(h)
          .send({ targetUserId: "bad", direction: "right" })
      ).status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .post("/api/v1/swipes")
          .set(h)
          .send({ targetUserId: userId, direction: "right" })
      ).status,
    ).toBe(400);
    expect((await swipe(0, tokens.accessToken, "left")).status).toBe(201);
    expect((await swipe(0)).status).toBe(409); // duplicate of a pass, refunded
    const q = await request(app).get("/api/v1/swipes/quota").set(h);
    expect(q.body.used).toBe(1);
  });

  it("refunds BEFORE the error response is sent (a slow refund must not leak a stale quota)", async () => {
    const { tokens, swipe } = await setup();
    expect((await swipe(0, tokens.accessToken, "left")).status).toBe(201);
    const real = quotaService.refundSwipe;
    const spy = vi.spyOn(quotaService, "refundSwipe").mockImplementation(async (...args) => {
      await new Promise((r) => setTimeout(r, 200)); // slow refund: only an awaited refund survives this
      return real(...args);
    });
    expect((await swipe(0)).status).toBe(409); // duplicate -> handler fails -> swipe refunded
    const q = await request(app).get("/api/v1/swipes/quota").set(bearer(tokens.accessToken));
    spy.mockRestore();
    expect(q.body.used).toBe(1);
  });

  it("requires authentication", async () => {
    expect((await request(app).post("/api/v1/swipes").send({})).status).toBe(401);
  });

  it("quota is per user", async () => {
    const a = await setup();
    const b = await registerWithProfile({ gender: "male", interestedIn: ["female"] });
    for (let i = 0; i < 3; i++) await a.swipe(i);
    const res = await request(app)
      .post("/api/v1/swipes")
      .set(bearer(b.tokens.accessToken))
      .send({ targetUserId: String(a.targets[0]._id), direction: "right" });
    expect(res.status).toBe(201);
  });
});

describe("SGT week math", () => {
  it.each([
    ["2026-12-06T16:00:00Z", "2026-12-06T16:00:00.000Z"], // Mon 00:00 SGT exactly
    ["2026-12-06T15:59:59.999Z", "2026-11-29T16:00:00.000Z"], // 1ms earlier -> previous week
    ["2026-12-08T03:00:00Z", "2026-12-06T16:00:00.000Z"], // Tue
    ["2026-12-13T15:59:59Z", "2026-12-06T16:00:00.000Z"], // Sun 23:59:59 SGT
  ])("startOfWeekSGT(%s) = %s", (input, expected) => {
    expect(startOfWeekSGT(new Date(input)).toISOString()).toBe(expected);
  });
});
