import request from "supertest";
import { Types } from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  YEAR_OF_STUDY_OPTIONS,
  formatYearOfStudy,
  profileSchema,
  swipeDeckFilterSchema,
  updateProfileSchema,
} from "@hackrift/shared";
import { Profile } from "../src/models";
import { MALES, FEMALES } from "../scripts/seedData";
import {
  app,
  bearer,
  profileBody,
  registerUser,
  resetDb,
  seedProfiledUser,
  startDb,
  stopDb,
} from "./helpers";
import { tokenFor } from "./chatHelpers";

beforeAll(startDb);
afterAll(stopDb);
beforeEach(resetDb);

describe("formatYearOfStudy", () => {
  it("is 'Year n' for 1 to 4 and 'Graduate' for 5", () => {
    expect([1, 2, 3, 4].map(formatYearOfStudy)).toEqual(["Year 1", "Year 2", "Year 3", "Year 4"]);
    expect(formatYearOfStudy(5)).toBe("Graduate");
  });
  it("the options are exactly 1 to 5", () => {
    expect([...YEAR_OF_STUDY_OPTIONS]).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("yearOfStudy is 1 to 5 everywhere", () => {
  const base = {
    displayName: "Alex",
    birthDate: "2002-01-01",
    gender: "male",
    interestedIn: ["female"],
    university: "NUS",
  };
  const year = (y: unknown) => profileSchema.safeParse({ ...base, yearOfStudy: y }).success;

  it("profileSchema accepts integers 1 to 5 (or none) and rejects the rest", () => {
    for (const y of [1, 2, 3, 4, 5]) expect(year(y), String(y)).toBe(true);
    expect(profileSchema.safeParse(base).success).toBe(true);
    for (const y of [0, 6, 8, -1, 2.5, "3", null]) expect(year(y), String(y)).toBe(false);
  });

  it("the deck filter accepts 1 to 5 (and Any) and rejects 0, 6 and above", () => {
    const f = (v: string) => swipeDeckFilterSchema.safeParse({ yearOfStudy: v });
    for (const y of ["1", "2", "3", "4", "5"]) expect(f(y).success, y).toBe(true);
    const five = f("5");
    expect(five.success && five.data.yearOfStudy).toBe(5);
    expect(f("Any")).toMatchObject({ success: true, data: { yearOfStudy: undefined } });
    for (const y of ["0", "6", "7", "8", "abc"]) expect(f(y).success, y).toBe(false);
  });

  it("year of study is locked after setup: the update schema refuses it", () => {
    expect(updateProfileSchema.safeParse({ yearOfStudy: 5 }).success).toBe(false);
  });

  it("the Mongoose model enforces the same bounds", async () => {
    const make = (yearOfStudy: number) =>
      Profile.create({
        userId: new Types.ObjectId(),
        displayName: "X",
        birthDate: new Date("2002-01-01"),
        gender: "male",
        university: "NUS",
        yearOfStudy,
      });
    await expect(make(5)).resolves.toBeTruthy();
    await expect(make(6)).rejects.toThrow(/yearOfStudy/);
    await expect(make(0)).rejects.toThrow(/yearOfStudy/);
  });

  it("POST /profile accepts Graduate (5) and refuses 6", async () => {
    const reg = await registerUser();
    const h = bearer(reg.tokens.accessToken);
    const bad = await request(app)
      .post("/api/v1/profile")
      .set(h)
      .send(profileBody({ yearOfStudy: 6 }));
    expect(bad.status).toBe(400);
    const ok = await request(app)
      .post("/api/v1/profile")
      .set(h)
      .send(profileBody({ yearOfStudy: 5 }));
    expect(ok.status).toBe(201);
    expect(ok.body.profile.yearOfStudy).toBe(5);
  });

  it("GET /swipes/deck filters Graduate (5) and rejects 6 and 8 with 400", async () => {
    const me = await seedProfiledUser({ mode: "friends", displayName: "Me" });
    await seedProfiledUser({ mode: "friends", displayName: "Grad", yearOfStudy: 5 });
    await seedProfiledUser({ mode: "friends", displayName: "Fresh", yearOfStudy: 1 });
    const h = bearer(tokenFor(String(me._id)));
    const get = (qs: string) => request(app).get(`/api/v1/swipes/deck${qs}`).set(h);
    const grad = await get("?yearOfStudy=5");
    expect(grad.body.deck.map((c: { displayName: string }) => c.displayName)).toEqual(["Grad"]);
    expect(grad.body.deck[0].yearOfStudy).toBe(5);
    for (const y of [6, 8]) expect((await get(`?yearOfStudy=${y}`)).status).toBe(400);
  });
});

describe("seed data", () => {
  it("every seeded student has a yearOfStudy between 1 and 5", () => {
    for (const p of [...MALES, ...FEMALES]) {
      expect(Number.isInteger(p.year), p.name).toBe(true);
      expect(p.year).toBeGreaterThanOrEqual(1);
      expect(p.year).toBeLessThanOrEqual(5);
    }
  });
});
