import { profileSchema, TRAIT_KEYS, valuesTraitsSchema } from "@hackrift/shared";
import { describe, expect, it } from "vitest";
import {
  FEMALE_AVATAR_IDS,
  MALE_AVATAR_IDS,
  MOCK_EMAIL,
  STUDENTS,
  TRAIT_MAX,
  TRAIT_MIN,
  isLocalMongoUri,
  summaryFor,
  traitsFor,
} from "../scripts/seedData";

describe("seed students", () => {
  it("are 10 men and 10 women with the agreed emails", () => {
    expect(STUDENTS).toHaveLength(20);
    expect(STUDENTS.filter((s) => s.gender === "male").map((s) => s.email)).toEqual(
      Array.from({ length: 10 }, (_, i) => `male${i + 1}@test.com`),
    );
    expect(STUDENTS.filter((s) => s.gender === "female").map((s) => s.email)).toEqual(
      Array.from({ length: 10 }, (_, i) => `female${i + 1}@test.com`),
    );
    for (const s of STUDENTS) expect(s.email).toMatch(MOCK_EMAIL);
  });

  it("every profile passes the real profile schema (18+, enums, lengths)", () => {
    for (const s of STUDENTS) {
      const res = profileSchema.safeParse({
        displayName: s.name,
        birthDate: s.born,
        gender: s.gender,
        interestedIn: [s.gender === "male" ? "female" : "male"],
        university: s.university,
        course: s.course,
        yearOfStudy: s.year,
        bio: s.bio,
        interests: s.interests,
        photos: [s.avatar],
      });
      expect(res.success, `${s.email}: ${res.success ? "" : res.error.message}`).toBe(true);
    }
  });

  it("names and the six universities are varied", () => {
    expect(new Set(STUDENTS.map((s) => s.name)).size).toBe(20);
    expect(new Set(STUDENTS.map((s) => s.university))).toEqual(
      new Set(["NUS", "NTU", "SMU", "SIT", "SUTD", "SUSS"]),
    );
  });

  it("each has a different JPEG portrait URL, matched to the persona's gender", () => {
    const urls = STUDENTS.map((s) => s.avatar);
    expect(new Set(urls).size).toBe(20);
    for (const u of urls) expect(u).toMatch(/^https:\/\/i\.pravatar\.cc\/400\?img=\d{1,2}$/);
    expect(urls.join()).not.toMatch(/svg/i);
    expect(STUDENTS.filter((s) => s.gender === "male").map((s) => s.avatar)).toEqual(
      MALE_AVATAR_IDS.map((id) => `https://i.pravatar.cc/400?img=${id}`),
    );
    expect(new Set([...MALE_AVATAR_IDS, ...FEMALE_AVATAR_IDS]).size).toBe(20);
    // children (2, 4), elderly (17), two-person (1) and face-paint (6) portraits are not used
    for (const bad of [1, 2, 4, 6, 17])
      expect([...MALE_AVATAR_IDS, ...FEMALE_AVATAR_IDS]).not.toContain(bad);
  });
});

describe("seed values", () => {
  it("scores are integers in 20-95 for every canonical trait, and valid for the real schema", () => {
    for (const s of STUDENTS) {
      expect(Object.keys(s.traits).sort()).toEqual([...TRAIT_KEYS].sort());
      expect(valuesTraitsSchema.safeParse(s.traits).success).toBe(true);
      for (const k of TRAIT_KEYS) {
        expect(Number.isInteger(s.traits[k])).toBe(true);
        expect(s.traits[k]).toBeGreaterThanOrEqual(TRAIT_MIN);
        expect(s.traits[k]).toBeLessThanOrEqual(TRAIT_MAX);
      }
    }
  });

  it("are random-looking but identical on every run", () => {
    expect(traitsFor(42)).toEqual(traitsFor(42));
    expect(traitsFor(42)).not.toEqual(traitsFor(43));
    const all = STUDENTS.flatMap((s) => TRAIT_KEYS.map((k) => s.traits[k]));
    expect(Math.max(...all) - Math.min(...all)).toBeGreaterThan(50); // a real spread, so rankings differ
    expect(new Set(STUDENTS.map((s) => JSON.stringify(s.traits))).size).toBe(20);
  });

  it("have a one-sentence summary that matches the scores", () => {
    for (const s of STUDENTS) {
      expect(s.summary).toBe(summaryFor(s.traits));
      expect(s.summary).toMatch(/^[^.]+\.$/);
    }
    const t = { family: 90, ambition: 80, openness: 50, adventurousness: 40, stability: 20 };
    expect(summaryFor(t)).toBe(
      "Mostly close to family and career-driven, and comfortable with change.",
    );
  });
});

describe("isLocalMongoUri (the wipe's safety check)", () => {
  it("accepts this machine", () => {
    for (const u of [
      "mongodb://localhost:27017/hackrift",
      "mongodb://127.0.0.1:27017/hackrift",
      "mongodb://user:p%40ss@localhost/hackrift?authSource=admin",
      "mongodb://[::1]:27017/hackrift",
      "mongodb://host.docker.internal:27017/hackrift",
      "mongodb://localhost:27017,localhost:27018/hackrift?replicaSet=rs0",
    ])
      expect(isLocalMongoUri(u), u).toBe(true);
  });
  it("refuses everything else", () => {
    for (const u of [
      "mongodb+srv://u:p@cluster0.abcde.mongodb.net/hackrift",
      "mongodb://u:p@cluster0-shard-00-00.abcde.mongodb.net:27017/hackrift",
      "mongodb://10.0.0.5:27017/hackrift",
      "mongodb://localhost.evil.com:27017/hackrift",
      "mongodb://localhost:27017,db.example.com:27017/hackrift", // one remote host is enough to refuse
      "mongodb://user:localhost@db.example.com/hackrift", // "localhost" in the password does not count
      "",
      "not a uri",
    ])
      expect(isLocalMongoUri(u), u).toBe(false);
  });
});
