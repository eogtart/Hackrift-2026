import { MAX_INTERESTS, MAX_PHOTOS, type ProfileDto } from "@hackrift/shared";
import { describe, expect, it } from "vitest";
import {
  BIO_MAX,
  addPhotoUrl,
  bioCounter,
  buildPatch,
  draftFromProfile,
  DUMMY_AVATAR_IDS,
  avatarUrl,
  limitInterestedIn,
  pickDummyPhoto,
  hasChanges,
  interestOptions,
  limitInterests,
  profileToCard,
  removePhoto,
  submitPhotoUrl,
  validatePatch,
} from "./profileEditLogic";

const saved: ProfileDto = {
  userId: "6b16e1d2b57211d15f380770",
  displayName: "Ann",
  birthDate: "2003-05-01",
  age: 23,
  gender: "female",
  interestedIn: ["male"],
  university: "NUS",
  mode: "friends",
  course: "Computer Science",
  yearOfStudy: 3,
  bio: "Coffee and climbing.",
  interests: ["Coffee", "Hiking"],
  photos: ["https://picsum.photos/seed/ann/400"],
  profileComplete: true,
};

describe("buildPatch", () => {
  it("is empty when nothing changed (also after trimming the bio)", () => {
    expect(buildPatch(saved, draftFromProfile(saved))).toEqual({});
    expect(
      buildPatch(saved, { ...draftFromProfile(saved), bio: "  Coffee and climbing.  " }),
    ).toEqual({});
    expect(hasChanges({})).toBe(false);
  });
  it("contains only the changed fields", () => {
    const d = draftFromProfile(saved);
    expect(buildPatch(saved, { ...d, bio: "New" })).toEqual({ bio: "New" });
    expect(buildPatch(saved, { ...d, interests: ["Gaming"] })).toEqual({ interests: ["Gaming"] });
    expect(buildPatch(saved, { ...d, photos: [...d.photos, "https://x.test/b.jpg"] })).toEqual({
      photos: [...d.photos, "https://x.test/b.jpg"],
    });
  });
  it("includes displayName (trimmed) and interestedIn when they change", () => {
    const d = draftFromProfile(saved);
    expect(buildPatch(saved, { ...d, displayName: "  Annabel  " })).toEqual({
      displayName: "Annabel",
    });
    expect(buildPatch(saved, { ...d, displayName: "  Ann " })).toEqual({});
    expect(buildPatch(saved, { ...d, interestedIn: ["male", "female"] })).toEqual({
      interestedIn: ["male", "female"],
    });
  });
  it("treats interestedIn as a set: the same genders in another order is not a change", () => {
    const two = { ...saved, interestedIn: ["male", "female"] as ProfileDto["interestedIn"] };
    expect(buildPatch(two, { ...draftFromProfile(two), interestedIn: ["female", "male"] })).toEqual(
      {},
    );
  });
  it("never includes a locked field", () => {
    const patch = buildPatch(saved, {
      displayName: "New",
      interestedIn: ["female"],
      bio: "x",
      interests: [],
      photos: ["https://x.test/a.jpg"],
    });
    expect(Object.keys(patch).sort()).toEqual([
      "bio",
      "displayName",
      "interestedIn",
      "interests",
      "photos",
    ]);
    for (const locked of ["gender", "birthDate", "university", "course", "yearOfStudy"])
      expect(patch).not.toHaveProperty(locked);
  });
  it("sends an empty bio to clear it, and treats a missing bio as empty", () => {
    expect(buildPatch(saved, { ...draftFromProfile(saved), bio: "" })).toEqual({ bio: "" });
    const noBio = { ...saved, bio: undefined };
    expect(buildPatch(noBio, draftFromProfile(noBio))).toEqual({});
  });
  it("a reordered interest list is a change", () => {
    expect(
      buildPatch(saved, { ...draftFromProfile(saved), interests: ["Hiking", "Coffee"] }),
    ).toEqual({
      interests: ["Hiking", "Coffee"],
    });
  });
});

describe("validatePatch uses the server's schema", () => {
  it("accepts an empty patch (the caller reports 'no changes') and good edits", () => {
    expect(validatePatch({})).toEqual({});
    expect(
      validatePatch({ bio: "hi", interests: ["a"], photos: ["https://x.test/a.jpg"] }),
    ).toEqual({});
  });
  it("rejects no photos, a long bio and too many interests, by field", () => {
    expect(validatePatch({ photos: [] }).photos).toMatch(/at least one photo/i);
    expect(validatePatch({ interestedIn: [] }).interestedIn).toBeTruthy();
    expect(validatePatch({ displayName: "  " }).displayName).toBeTruthy();
    expect(validatePatch({ bio: "x".repeat(BIO_MAX + 1) }).bio).toBeTruthy();
    expect(
      validatePatch({ interests: Array.from({ length: MAX_INTERESTS + 1 }, (_, i) => `i${i}`) })
        .interests,
    ).toBeTruthy();
  });
});

describe("submitPhotoUrl", () => {
  const one = ["https://x.test/a.jpg"];
  it("appends the trimmed URL and clears the input", () => {
    expect(submitPhotoUrl(one, "  https://cdn.test/p?id=1&w=2 ")).toEqual({
      photos: [...one, "https://cdn.test/p?id=1&w=2"],
      input: "",
      error: null,
    });
  });
  it("keeps the list and the text, with a reason, for invalid, non-http(s) and duplicate input", () => {
    for (const [raw, msg] of [
      ["nope", /not a valid url/i],
      ["ftp://x.test/a.jpg", /http\(s\)/],
      ["javascript:alert(1)", /http\(s\)/],
      ["https://x.test/a.jpg", /already added/i],
      ["   ", /enter an image url/i],
    ] as const) {
      const r = submitPhotoUrl(one, raw);
      expect(r.photos, raw).toEqual(one);
      expect(r.input, raw).toBe(raw);
      expect(r.error, raw).toMatch(msg);
    }
  });
  it("refuses a seventh photo", () => {
    const six = Array.from({ length: 6 }, (_, i) => `https://x.test/${i}`);
    expect(submitPhotoUrl(six, "https://x.test/new").error).toMatch(/up to 6/);
  });
});

describe("photos", () => {
  const one = ["https://x.test/a.jpg"];
  it("adds a valid http(s) url", () => {
    expect(addPhotoUrl(one, " https://x.test/b.jpg ")).toEqual({
      ok: true,
      value: [...one, "https://x.test/b.jpg"],
    });
  });
  it("rejects blank, malformed, non-http(s), duplicate and over-limit urls", () => {
    for (const bad of [
      "",
      "   ",
      "not a url",
      "javascript:alert(1)",
      "file:///etc/passwd",
      one[0]!,
    ])
      expect(addPhotoUrl(one, bad).ok, bad).toBe(false);
    const full = Array.from({ length: MAX_PHOTOS }, (_, i) => `https://x.test/${i}.jpg`);
    expect(addPhotoUrl(full, "https://x.test/new.jpg")).toEqual({
      ok: false,
      error: expect.stringContaining(String(MAX_PHOTOS)),
    });
  });
  it("cannot remove the last photo", () => {
    expect(removePhoto(one, one[0]!)).toEqual({ ok: false, error: "Keep at least one photo." });
    expect(removePhoto([...one, "https://x.test/b.jpg"], one[0]!)).toEqual({
      ok: true,
      value: ["https://x.test/b.jpg"],
    });
  });
  it("dummy photos are pravatar JPEG portraits from the vetted adult list, never one already used", () => {
    expect(avatarUrl(12)).toBe("https://i.pravatar.cc/400?img=12");
    const all = DUMMY_AVATAR_IDS.map(avatarUrl);
    expect(new Set(DUMMY_AVATAR_IDS).size).toBe(DUMMY_AVATAR_IDS.length);
    for (const id of DUMMY_AVATAR_IDS) expect(id >= 1 && id <= 70).toBe(true);
    for (const id of [2, 4, 17, 37, 42, 46, 63, 65, 66, 69, 70])
      expect(DUMMY_AVATAR_IDS).not.toContain(id); // children / elderly
    for (let i = 0; i < 50; i++) {
      const url = pickDummyPhoto(one)!;
      expect(all).toContain(url);
      expect(addPhotoUrl(one, url).ok).toBe(true);
    }
    expect(pickDummyPhoto([], () => 0)).toBe(avatarUrl(DUMMY_AVATAR_IDS[0]!));
    expect(pickDummyPhoto([], () => 0.9999999)).toBe(avatarUrl(DUMMY_AVATAR_IDS.at(-1)!));
    // skips ids already in the profile, and gives up (null) only when every one is used
    expect(pickDummyPhoto([avatarUrl(DUMMY_AVATAR_IDS[0]!)], () => 0)).toBe(
      avatarUrl(DUMMY_AVATAR_IDS[1]!),
    );
    expect(pickDummyPhoto(all)).toBeNull();
  });
});

describe("misc", () => {
  it("counts bio characters", () => {
    expect(bioCounter("")).toBe(`0/${BIO_MAX}`);
    expect(bioCounter("hello")).toBe(`5/${BIO_MAX}`);
  });
  it("keeps at least one interestedIn gender", () => {
    expect(limitInterestedIn([]).ok).toBe(false);
    expect(limitInterestedIn(["male"])).toEqual({ ok: true, value: ["male"] });
  });
  it("limits interests", () => {
    expect(limitInterests(["a"]).ok).toBe(true);
    expect(limitInterests(Array.from({ length: MAX_INTERESTS + 1 }, (_, i) => `i${i}`)).ok).toBe(
      false,
    );
  });
  it("keeps custom interests selectable", () => {
    expect(interestOptions(["A", "B"], ["B", "Custom"])).toEqual(["A", "B", "Custom"]);
  });
  it("renders the own profile as a deck card with no values score", () => {
    const card = profileToCard(saved);
    expect(card).toMatchObject({
      displayName: "Ann",
      age: 23,
      university: "NUS",
      compatibilityScore: null,
    });
    expect(card).not.toHaveProperty("birthDate");
    expect(profileToCard({ ...saved, bio: undefined })).not.toHaveProperty("bio");
  });
});
