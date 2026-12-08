import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { compatibilityScore, DECK_SIZE, type ValuesTraits } from "@hackrift/shared";
import { User, ValuesProfile } from "../src/models";
import { app, bearer, resetDb, seedProfiledUser, startDb, stopDb } from "./helpers";
import { tokenFor } from "./chatHelpers";

const MALE = { gender: "male", interestedIn: ["female"], displayName: "Me" };
const FEMALE = { gender: "female", interestedIn: ["male"] };

const flat = (n: number): ValuesTraits => ({
  family: n,
  ambition: n,
  openness: n,
  adventurousness: n,
  stability: n,
});
const traits = (
  family: number,
  ambition: number,
  openness: number,
  adventurousness: number,
  stability: number,
): ValuesTraits => ({
  family,
  ambition,
  openness,
  adventurousness,
  stability,
});

/** A user who is eligible for `me`'s deck. `values` null means no ValuesProfile at all. */
async function candidate(
  name: string,
  values: ValuesTraits | null,
  status: "completed" | "pending" = "completed",
) {
  const u = await seedProfiledUser({ ...FEMALE, displayName: name });
  if (values)
    await ValuesProfile.create({ userId: u._id, status, traits: values, interviewSummary: "x" });
  return u;
}
async function me(values: ValuesTraits | null, status: "completed" | "pending" = "completed") {
  const u = await seedProfiledUser(MALE);
  if (values)
    await ValuesProfile.create({ userId: u._id, status, traits: values, interviewSummary: "x" });
  return u;
}
const deckOf = async (userId: string) => {
  const res = await request(app)
    .get("/api/v1/swipes/deck")
    .set(bearer(tokenFor(userId)));
  expect(res.status).toBe(200);
  return res.body.deck as { displayName: string; compatibilityScore: number | null }[];
};
const summary = (deck: { displayName: string; compatibilityScore: number | null }[]) =>
  deck.map((c) => [c.displayName, c.compatibilityScore]);

beforeAll(startDb);
afterAll(stopDb);
beforeEach(resetDb);

describe("compatibilityScore = round(mean(100 - |u_k - c_k|))", () => {
  it("is 100 for identical traits and symmetric", () => {
    expect(compatibilityScore(flat(37), flat(37))).toBe(100);
    const a = traits(10, 80, 45, 99, 3);
    const b = traits(60, 20, 45, 1, 77);
    expect(compatibilityScore(a, b)).toBe(compatibilityScore(b, a));
  });
  it("matches hand-computed values", () => {
    // diffs 10,10,0,40,40 -> (90+90+100+60+60)/5
    expect(compatibilityScore(flat(50), traits(60, 40, 50, 90, 10))).toBe(80);
    expect(compatibilityScore(flat(50), flat(90))).toBe(60);
    expect(compatibilityScore(flat(1), flat(100))).toBe(1); // the widest possible gap on every trait
  });
  it("rounds to the nearest integer (99.4 -> 99, 99.6 -> 100)", () => {
    expect(compatibilityScore(flat(50), traits(53, 50, 50, 50, 50))).toBe(99); // (500-3)/5 = 99.4
    expect(compatibilityScore(flat(50), traits(52, 50, 50, 50, 50))).toBe(100); // (500-2)/5 = 99.6
    expect(compatibilityScore(flat(50), traits(55, 50, 50, 50, 50))).toBe(99); // (500-5)/5 = 99.0
  });
});

describe("GET /api/v1/swipes/deck: ranking by values compatibility", () => {
  it("returns the score of every candidate and sorts them from best to worst", async () => {
    const mine = await me(flat(50));
    // inserted out of order on purpose
    await candidate("C", flat(90)); // diff 40 -> 60
    await candidate("A", flat(50)); // identical -> 100
    await candidate("E", flat(100)); // diff 50 -> 50
    await candidate("B", traits(60, 40, 50, 90, 10)); // 80
    await candidate("D", flat(1)); // diff 49 -> 51
    expect(summary(await deckOf(String(mine._id)))).toEqual([
      ["A", 100],
      ["B", 80],
      ["C", 60],
      ["D", 51],
      ["E", 50],
    ]);
  });

  it("puts candidates without a completed profile below every scored candidate, with a null score", async () => {
    const mine = await me(flat(50));
    await candidate("NoValues", null);
    await candidate("Pending", flat(50), "pending"); // perfect traits, but the interview is not completed
    await candidate("Low", flat(100)); // 50
    await candidate("High", flat(55)); // 95
    const deck = await deckOf(String(mine._id));
    expect(summary(deck.slice(0, 2))).toEqual([
      ["High", 95],
      ["Low", 50],
    ]);
    expect(deck.slice(2).map((c) => c.compatibilityScore)).toEqual([null, null]);
    expect(
      deck
        .slice(2)
        .map((c) => c.displayName)
        .sort(),
    ).toEqual(["NoValues", "Pending"]);
  });

  it.each([
    ["no values profile at all", null, "completed"],
    ["a pending (unfinished) values profile", flat(50), "pending"],
  ] as const)(
    "keeps the old behaviour for a user with %s: every score null, deck still filled",
    async (_label, values, status) => {
      const mine = await me(values, status);
      // 12 eligible candidates, 4 with perfect values: none may be scored or ranked for this user
      for (let i = 0; i < 12; i++) await candidate(`c${i}`, i < 4 ? flat(50) : null);
      const deck = await deckOf(String(mine._id));
      expect(deck).toHaveLength(DECK_SIZE);
      expect(deck.every((c) => c.compatibilityScore === null)).toBe(true);
    },
  );

  it("ranks the WHOLE pool, not a random sample of 10: the 10 best of 14 are returned in order", async () => {
    const mine = await me(flat(50));
    // candidate i is 3*i away on every trait: score 100 - 3i  (100, 97, ..., 61)
    for (const i of [7, 2, 13, 0, 9, 4, 11, 1, 6, 12, 3, 8, 5, 10])
      await candidate(`c${i}`, flat(50 + 3 * i));
    const deck = await deckOf(String(mine._id));
    expect(deck).toHaveLength(DECK_SIZE);
    expect(deck.map((c) => c.compatibilityScore)).toEqual([
      100, 97, 94, 91, 88, 85, 82, 79, 76, 73,
    ]);
    expect(deck.map((c) => c.displayName)).toEqual([
      "c0",
      "c1",
      "c2",
      "c3",
      "c4",
      "c5",
      "c6",
      "c7",
      "c8",
      "c9",
    ]);
  });

  it("scored candidates fill the deck first, then unscored ones", async () => {
    const mine = await me(flat(50));
    for (let i = 0; i < 3; i++) await candidate(`s${i}`, flat(50 + 10 * i)); // 100, 90, 80
    for (let i = 0; i < 12; i++) await candidate(`n${i}`, null);
    const deck = await deckOf(String(mine._id));
    expect(deck).toHaveLength(DECK_SIZE);
    expect(deck.slice(0, 3).map((c) => c.compatibilityScore)).toEqual([100, 90, 80]);
    expect(deck.slice(3).every((c) => c.compatibilityScore === null)).toBe(true);
  });

  it("never exposes anyone's traits, summary or answers, only the resulting number", async () => {
    const mine = await me(flat(50));
    const c = await candidate("A", flat(60));
    await ValuesProfile.updateOne(
      { userId: c._id },
      { $set: { answers: [{ questionId: "family", answer: "secret thoughts here" }] } },
    );
    const res = await request(app)
      .get("/api/v1/swipes/deck")
      .set(bearer(tokenFor(String(mine._id))));
    const text = JSON.stringify(res.body);
    expect(text).not.toMatch(/traits|interviewSummary|answers|secret thoughts|adventurousness/);
    expect(res.body.deck[0].compatibilityScore).toBe(90);
  });

  it("still excludes deleted accounts and people already swiped on, however well they match", async () => {
    const mine = await me(flat(50));
    const gone = await candidate("Gone", flat(50));
    const swiped = await candidate("Swiped", flat(50));
    await candidate("Ok", flat(80));
    await User.updateOne({ _id: gone._id }, { $set: { deletedAt: new Date() } });
    await request(app)
      .post("/api/v1/swipes")
      .set(bearer(tokenFor(String(mine._id))))
      .send({ targetUserId: String(swiped._id), direction: "left" });
    expect(summary(await deckOf(String(mine._id)))).toEqual([["Ok", 70]]);
  });

  it("is deterministic for scored candidates across repeated requests", async () => {
    const mine = await me(flat(50));
    for (const n of [55, 75, 52, 90, 65]) await candidate(`v${n}`, flat(n));
    const first = summary(await deckOf(String(mine._id)));
    for (let i = 0; i < 3; i++) expect(summary(await deckOf(String(mine._id)))).toEqual(first);
  });
});
