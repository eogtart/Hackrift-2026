import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Profile, Swipe } from "../src/models";
import { escapeRegex, filterConditions } from "../src/services/swipe.service";
import { app, bearer, resetDb, seedProfiledUser, startDb, stopDb } from "./helpers";
import { tokenFor } from "./chatHelpers";

beforeAll(startDb);
afterAll(stopDb);
beforeEach(resetDb);

const as = (id: unknown) => bearer(tokenFor(String(id)));
const get = (id: unknown, qs = "") => request(app).get(`/api/v1/swipes/deck${qs}`).set(as(id));
const names = async (id: unknown, qs = "") =>
  ((await get(id, qs)).body.deck as { displayName: string }[]).map((c) => c.displayName).sort();

/** A viewer in friends mode (no gender filter) and a fixed cast of candidates. */
async function cast() {
  const me = await seedProfiledUser({ mode: "friends", displayName: "Me" });
  const mk = (displayName: string, over: Record<string, unknown>) =>
    seedProfiledUser({ mode: "friends", displayName, ...over });
  await mk("Ann", {
    university: "NUS",
    yearOfStudy: 2,
    course: "Computer Science",
    interests: ["Coffee", "Hiking"],
  });
  await mk("Ben", {
    university: "NUS",
    yearOfStudy: 3,
    course: "Computer Engineering",
    interests: ["Gaming", "gym"],
  });
  await mk("Cleo", {
    university: "NTU",
    yearOfStudy: 2,
    course: "Business",
    interests: ["Art", "Coffee"],
  });
  await mk("Dan", {
    university: "SMU",
    yearOfStudy: 4,
    course: "C++ Programming Society",
    interests: ["Anime"],
  });
  await mk("Eve", {
    university: "NTU",
    yearOfStudy: 3,
    course: "Accountancy (Honours)",
    interests: [],
  });
  return me;
}
const ALL = ["Ann", "Ben", "Cleo", "Dan", "Eve"];

describe("GET /api/v1/swipes/deck filters", () => {
  it("no filters (or Any / empty values) returns everyone", async () => {
    const me = await cast();
    expect(await names(me._id)).toEqual(ALL);
    expect(await names(me._id, "?university=Any&yearOfStudy=Any&course=&interests=")).toEqual(ALL);
  });

  it("university: exact match", async () => {
    const me = await cast();
    expect(await names(me._id, "?university=NUS")).toEqual(["Ann", "Ben"]);
    expect(await names(me._id, "?university=NTU")).toEqual(["Cleo", "Eve"]);
    expect(await names(me._id, "?university=SUTD")).toEqual([]);
  });

  it("yearOfStudy: exact match", async () => {
    const me = await cast();
    expect(await names(me._id, "?yearOfStudy=2")).toEqual(["Ann", "Cleo"]);
    expect(await names(me._id, "?yearOfStudy=4")).toEqual(["Dan"]);
    expect(await names(me._id, "?yearOfStudy=1")).toEqual([]);
  });

  it("university and year combine (AND)", async () => {
    const me = await cast();
    expect(await names(me._id, "?university=NTU&yearOfStudy=3")).toEqual(["Eve"]);
    expect(await names(me._id, "?university=NUS&yearOfStudy=4")).toEqual([]);
  });

  it("course: partial and case-insensitive", async () => {
    const me = await cast();
    expect(await names(me._id, "?course=Computer")).toEqual(["Ann", "Ben"]);
    expect(await names(me._id, "?course=computer%20sci")).toEqual(["Ann"]);
    expect(await names(me._id, "?course=BUSINESS")).toEqual(["Cleo"]);
    expect(await names(me._id, "?course=zzz")).toEqual([]);
  });

  it("course: regex characters are plain text, so 'C++' and '(' never break the query", async () => {
    const me = await cast();
    const plus = await get(me._id, `?course=${encodeURIComponent("C++")}`);
    expect(plus.status).toBe(200);
    expect(plus.body.deck.map((c: { displayName: string }) => c.displayName)).toEqual(["Dan"]);
    for (const evil of ["(", "[", "*", "\\", "a|b", ".*", "?", "$^", "{1"]) {
      const res = await get(me._id, `?course=${encodeURIComponent(evil)}`);
      expect(res.status, evil).toBe(200);
    }
    // '.' is a literal dot, not "any character": it must not match every course
    expect(await names(me._id, "?course=.")).toEqual([]);
    expect(await names(me._id, `?course=${encodeURIComponent("(Hon")}`)).toEqual(["Eve"]);
  });

  it("interests: at least one of the selected, ignoring case; comma-separated or repeated", async () => {
    const me = await cast();
    expect(await names(me._id, "?interests=Coffee")).toEqual(["Ann", "Cleo"]);
    expect(await names(me._id, "?interests=coffee,GYM")).toEqual(["Ann", "Ben", "Cleo"]);
    expect(await names(me._id, "?interests=Anime&interests=Art")).toEqual(["Cleo", "Dan"]);
    expect(await names(me._id, "?interests=Hik")).toEqual([]); // whole tags, not substrings
    expect(await names(me._id, "?interests=Knitting")).toEqual([]);
  });

  it("interests with regex characters are matched literally", async () => {
    const me = await cast();
    await seedProfiledUser({
      mode: "friends",
      displayName: "Fay",
      interests: ["C++", "R&B (live)"],
    });
    expect(await names(me._id, `?interests=${encodeURIComponent("C++")}`)).toEqual(["Fay"]);
    expect(await names(me._id, `?interests=${encodeURIComponent("R&B (live)")}`)).toEqual(["Fay"]);
    expect(await names(me._id, "?interests=.*")).toEqual([]);
  });

  it("all filters together narrow the pool", async () => {
    const me = await cast();
    expect(
      await names(me._id, "?university=NUS&yearOfStudy=3&course=engineering&interests=gaming"),
    ).toEqual(["Ben"]);
    expect(
      await names(me._id, "?university=NUS&yearOfStudy=3&course=engineering&interests=art"),
    ).toEqual([]);
  });

  it("clearing the filters brings everyone back, and filters never change who may appear", async () => {
    const me = await cast();
    expect(await names(me._id, "?university=NUS")).toEqual(["Ann", "Ben"]);
    expect(await names(me._id)).toEqual(ALL);
    // other-mode people and people already swiped stay out whatever the filter
    await seedProfiledUser({ mode: "dating", displayName: "Gus", university: "NUS" });
    const ann = await Profile.findOne({ displayName: "Ann" }).lean();
    await Swipe.create({
      swiperId: me._id,
      targetId: ann!.userId,
      direction: "left",
      mode: "friends",
    });
    expect(await names(me._id, "?university=NUS")).toEqual(["Ben"]);
  });

  it("rejects invalid values with a 400", async () => {
    const me = await cast();
    for (const qs of [
      "?university=MIT",
      "?yearOfStudy=0",
      "?yearOfStudy=9",
      "?yearOfStudy=abc",
      `?course=${"x".repeat(101)}`,
      `?interests=${Array.from({ length: 16 }, (_, i) => `t${i}`).join(",")}`,
    ])
      expect((await get(me._id, qs)).status, qs).toBe(400);
  });

  it("reset with filters recycles only the passes that match them", async () => {
    const me = await cast();
    const ann = await Profile.findOne({ displayName: "Ann" }).lean();
    const cleo = await Profile.findOne({ displayName: "Cleo" }).lean();
    // pass on everyone, so the deck is empty
    for (const p of await Profile.find({ displayName: { $ne: "Me" } }).lean())
      await Swipe.create({
        swiperId: me._id,
        targetId: p.userId,
        direction: "left",
        mode: "friends",
      });
    expect(await names(me._id)).toEqual([]);

    expect(await names(me._id, "?university=NUS&reset=true")).toEqual(["Ann", "Ben"]);
    expect(await Swipe.countDocuments({ swiperId: me._id })).toBe(3); // Cleo, Dan, Eve still passed
    expect(await Swipe.exists({ swiperId: me._id, targetId: cleo!.userId })).toBeTruthy();
    expect(await Swipe.exists({ swiperId: me._id, targetId: ann!.userId })).toBeNull();
  });
});

describe("filter helpers", () => {
  it("escapeRegex escapes every metacharacter", () => {
    expect(escapeRegex("C++")).toBe("C\\+\\+");
    expect(escapeRegex("a.b*c?d(e)f[g]h{i}j|k^l$m\\n")).toBe(
      "a\\.b\\*c\\?d\\(e\\)f\\[g\\]h\\{i\\}j\\|k\\^l\\$m\\\\n",
    );
    expect(new RegExp(escapeRegex("(C++"), "i").test("x (c++ y")).toBe(true);
  });
  it("filterConditions is empty without filters and skips blank ones", () => {
    expect(filterConditions()).toEqual({});
    expect(filterConditions({ course: "   ", interests: [] })).toEqual({});
    expect(filterConditions({ university: "NUS", yearOfStudy: 2 })).toEqual({
      university: "NUS",
      yearOfStudy: 2,
    });
  });
});

describe("Profile indexes", () => {
  it("has the { mode, university, yearOfStudy } index for filtered decks", async () => {
    const keys = (await Profile.collection.indexes()).map((i) => i.key);
    expect(keys).toContainEqual({ mode: 1, university: 1, yearOfStudy: 1 });
  });
});
