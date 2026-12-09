import { profileSchema, TRAIT_KEYS, valuesTraitsSchema } from "@hackrift/shared";
import { describe, expect, it } from "vitest";
import {
  FEMALE_PORTRAIT_IDS,
  MALE_PORTRAIT_IDS,
  MOCK_EMAIL,
  STUDENTS,
  TRAIT_MAX,
  TRAIT_MIN,
  formatTable,
  portraitUrl,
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

  it("men have a unique 600x600 Pexels portrait each", () => {
    const men = STUDENTS.filter((x) => x.gender === "male");
    expect(MALE_PORTRAIT_IDS).toHaveLength(10);
    expect(new Set(MALE_PORTRAIT_IDS).size).toBe(10);
    for (const s of men) {
      expect(s.avatar).toBe(portraitUrl("male", s.n));
      expect(s.avatar).toMatch(
        /^https:\/\/images\.pexels\.com\/photos\/\d+\/pexels-photo-\d+\.jpeg\?[^ ]*w=600&h=600&fit=crop$/,
      );
      expect(s.avatar).not.toMatch(/svg|randomuser|thispersondoesnotexist/i);
    }
    expect(new Set(men.map((s) => s.avatar)).size).toBe(10);
  });

  it("women have a unique 600x600 face-cropped Unsplash portrait each", () => {
    const women = STUDENTS.filter((s) => s.gender === "female");
    expect(FEMALE_PORTRAIT_IDS).toHaveLength(10);
    expect(new Set(FEMALE_PORTRAIT_IDS).size).toBe(10);
    for (const s of women) {
      expect(s.avatar).toBe(portraitUrl("female", s.n));
      expect(s.avatar).toMatch(
        /^https:\/\/images\.unsplash\.com\/photo-[\w-]+\?w=600&h=600&fit=crop&crop=faces/,
      );
      expect(s.avatar).not.toMatch(/svg|source\.unsplash|randomuser|thispersondoesnotexist/i);
    }
    expect(new Set(women.map((s) => s.avatar)).size).toBe(10);
    expect(new Set(STUDENTS.map((s) => s.avatar)).size).toBe(20);
  });

  it("the women have Singaporean Chinese names", () => {
    const names = STUDENTS.filter((s) => s.gender === "female").map((s) => s.name);
    expect(names).toEqual([
      "Tan Wei Ling",
      "Chloe Teo",
      "Rachel Chua",
      "Lim Jia Min",
      "Nicole Ong",
      "Sarah Ng",
      "Chan Xin Yi",
      "Goh Shu Hui",
      "Valerie Yeo",
      "Amanda Seah",
    ]);
  });

  it("the men have Singaporean Chinese names", () => {
    const names = STUDENTS.filter((s) => s.gender === "male").map((s) => s.name);
    expect(names).toEqual([
      "Lau Wei Ming",
      "Marcus Lim",
      "Lee Jun Hao",
      "Ryan Tan",
      "Aaron Chua",
      "Darren Ng",
      "Ethan Goh",
      "Koh Kai Xuan",
      "Wong Wei Jie",
      "Isaac Yeo",
    ]);
  });
});

describe("seed years", () => {
  it("mixes years 1-4 with Graduate (5), across both genders", () => {
    const years = new Set(STUDENTS.map((s) => s.year));
    expect([...years].sort()).toEqual([1, 2, 3, 4, 5]);
    expect(new Set(STUDENTS.filter((s) => s.year === 5).map((s) => s.gender))).toEqual(
      new Set(["male", "female"]),
    );
  });
});

describe("seed modes", () => {
  it("half friends and half dating, and both pools have both genders", () => {
    expect(STUDENTS.filter((s) => s.mode === "friends")).toHaveLength(10);
    expect(STUDENTS.filter((s) => s.mode === "dating")).toHaveLength(10);
    for (const mode of ["friends", "dating"] as const)
      for (const gender of ["male", "female"] as const)
        expect(STUDENTS.filter((s) => s.mode === mode && s.gender === gender)).toHaveLength(5);
    expect(STUDENTS.filter((s) => s.mode === "friends").map((s) => s.email)).toEqual([
      ...[1, 2, 3, 4, 5].map((i) => `male${i}@test.com`),
      ...[1, 2, 3, 4, 5].map((i) => `female${i}@test.com`),
    ]);
  });
});

describe("seed values", () => {
  it("scores are integers in 25-95 for every canonical trait, and valid for the real schema", () => {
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

describe("formatTable", () => {
  it("pads every column to its widest cell and adds a separator row", () => {
    expect(
      formatTable(
        ["A", "Name"],
        [
          ["x", "Wei Ming"],
          ["longer", "Li"],
        ],
      ),
    ).toBe(["A      | Name", "-------|---------", "x      | Wei Ming", "longer | Li"].join("\n"));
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
