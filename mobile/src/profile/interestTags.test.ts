import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  MAX_INTEREST_LENGTH,
  MAX_INTERESTS,
  profileSchema,
  updateProfileSchema,
} from "@hackrift/shared";
import { addInterestTag, removeInterestTag, toggleInterestTag } from "./interestTags";

const many = (n: number) => Array.from({ length: n }, (_, i) => `tag${i}`);

describe("addInterestTag", () => {
  it("trims leading and trailing whitespace", () => {
    expect(addInterestTag(["Gym"], "   Rock climbing \n")).toEqual({
      ok: true,
      value: ["Gym", "Rock climbing"],
    });
  });
  it("blocks empty and whitespace-only tags", () => {
    for (const raw of ["", "   ", "\t\n"])
      expect(addInterestTag([], raw)).toEqual({ ok: false, error: "Type a tag first." });
  });
  it("allows exactly 25 characters and blocks 26 (after trimming)", () => {
    expect(addInterestTag([], "x".repeat(MAX_INTEREST_LENGTH)).ok).toBe(true);
    expect(addInterestTag([], `  ${"x".repeat(MAX_INTEREST_LENGTH)}  `).ok).toBe(true);
    const res = addInterestTag([], "x".repeat(MAX_INTEREST_LENGTH + 1));
    expect(res).toEqual({ ok: false, error: "Tags can be up to 25 characters." });
  });
  it("blocks case-insensitive duplicates and names the existing tag", () => {
    expect(addInterestTag(["Coffee"], "coffee")).toEqual({
      ok: false,
      error: '"Coffee" is already in your interests.',
    });
    expect(addInterestTag(["Board games"], "  BOARD GAMES ").ok).toBe(false);
    expect(addInterestTag(["Coffee"], "Coffees").ok).toBe(true);
  });
  it("allows 15 tags and blocks the 16th", () => {
    expect(addInterestTag(many(MAX_INTERESTS - 1), "last").ok).toBe(true);
    expect(addInterestTag(many(MAX_INTERESTS), "one more")).toEqual({
      ok: false,
      error: "You can add up to 15 interests.",
    });
  });
  it("keeps the typed capitalisation and does not change the list it was given", () => {
    const current = ["Gym"];
    const res = addInterestTag(current, "C++ Club");
    expect(res).toEqual({ ok: true, value: ["Gym", "C++ Club"] });
    expect(current).toEqual(["Gym"]);
  });
});

describe("toggleInterestTag / removeInterestTag", () => {
  it("a preset toggles off ignoring case and on under the same rules", () => {
    expect(toggleInterestTag(["Gym", "Art"], "gym")).toEqual({ ok: true, value: ["Art"] });
    expect(toggleInterestTag(["Art"], "Gym")).toEqual({ ok: true, value: ["Art", "Gym"] });
    expect(toggleInterestTag(many(MAX_INTERESTS), "Gym").ok).toBe(false);
  });
  it("removing works at the limit and ignores case", () => {
    expect(removeInterestTag(["Gym", "Art"], "ART")).toEqual(["Gym"]);
    expect(toggleInterestTag(many(MAX_INTERESTS), "tag3").ok).toBe(true);
  });
});

describe("shared interests schema (the server's rule)", () => {
  const base = {
    displayName: "Alex",
    birthDate: "2002-01-01",
    gender: "male",
    interestedIn: ["female"],
    university: "NUS",
  };
  const parse = (interests: unknown) => profileSchema.safeParse({ ...base, interests });

  it("accepts up to 15 tags of up to 25 characters and trims them", () => {
    const ok = parse(["  a  ", ...many(14)]);
    expect(ok.success && ok.data.interests[0]).toBe("a");
    expect(parse(["x".repeat(25)]).success).toBe(true);
  });
  it("rejects 16 tags, a 26 character tag and blank tags", () => {
    expect(parse(many(16)).success).toBe(false);
    expect(parse(["x".repeat(26)]).success).toBe(false);
    expect(parse(["ok", "   "]).success).toBe(false);
  });
  it("rejects case-insensitive duplicates, and the update schema too", () => {
    const res = parse(["Coffee", "coffee"]);
    expect(res.success).toBe(false);
    expect(res.success ? "" : res.error.issues[0]!.message).toBe('"coffee" is listed twice');
    expect(updateProfileSchema.safeParse({ interests: ["Gym", "GYM"] }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ interests: ["Gym", "Art"] }).success).toBe(true);
  });
});

describe("the editor is used by both profile forms", () => {
  const read = (rel: string) => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");
  it("setup and edit render InterestTagsEditor; the editor limits input and ellipsizes long tags", () => {
    expect(read("screens/ProfileSetupScreen.tsx")).toMatch(/<InterestTagsEditor/);
    expect(read("screens/ProfileEditScreen.tsx")).toMatch(/<InterestTagsEditor/);
    const ui = read("components/InterestTagsEditor.tsx");
    expect(ui).toMatch(/placeholder="Add custom tag\.\.\."/);
    expect(ui).toMatch(/maxLength=\{MAX_INTEREST_LENGTH\}/);
    expect(ui).toMatch(/onSubmitEditing=\{add\}/);
    expect(ui).toMatch(/numberOfLines=\{1\}/);
    expect(ui).toMatch(/ellipsizeMode="tail"/);
  });
});
