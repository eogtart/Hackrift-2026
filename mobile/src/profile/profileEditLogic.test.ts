import { MAX_INTERESTS, MAX_PHOTOS, updateProfileSchema, type ProfileDto } from "@hackrift/shared";
import { describe, expect, it } from "vitest";
import {
  BIO_MAX,
  appendPhoto,
  canAddPhoto,
  photoDataUri,
  bioCounter,
  buildPatch,
  draftFromProfile,
  limitInterestedIn,
  hasChanges,
  interestOptions,
  limitInterests,
  profileToCard,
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
  it("rejects a long bio, too many interests and a non-http(s) photo, by field", () => {
    expect(validatePatch({ photos: ["javascript:alert(1)"] }).photos).toBeTruthy();
    expect(validatePatch({ interestedIn: [] }).interestedIn).toBeTruthy();
    expect(validatePatch({ displayName: "  " }).displayName).toBeTruthy();
    expect(validatePatch({ bio: "x".repeat(BIO_MAX + 1) }).bio).toBeTruthy();
    expect(
      validatePatch({ interests: Array.from({ length: MAX_INTERESTS + 1 }, (_, i) => `i${i}`) })
        .interests,
    ).toBeTruthy();
  });
});

describe("gallery photos", () => {
  const one = ["data:image/jpeg;base64,AAAA"];
  it("turns a picker asset into a base64 data URI, defaulting to JPEG", () => {
    expect(photoDataUri({ base64: "QUJD", mimeType: "image/png" })).toBe(
      "data:image/png;base64,QUJD",
    );
    expect(photoDataUri({ base64: "QUJD", mimeType: "IMAGE/WEBP" })).toBe(
      "data:image/webp;base64,QUJD",
    );
    expect(photoDataUri({ base64: "QUJD" })).toBe("data:image/jpeg;base64,QUJD");
    expect(photoDataUri({ base64: "QUJD", mimeType: null })).toBe("data:image/jpeg;base64,QUJD");
    // a type the server would refuse is stored as JPEG (the picker re-encodes when quality < 1)
    expect(photoDataUri({ base64: "QUJD", mimeType: "image/svg+xml" })).toBe(
      "data:image/jpeg;base64,QUJD",
    );
  });
  it("returns null when the picker gave no data", () => {
    expect(photoDataUri({ base64: null })).toBeNull();
    expect(photoDataUri({ base64: "" })).toBeNull();
    expect(photoDataUri({})).toBeNull();
  });
  it("every produced URI is accepted by the server's photo schema", () => {
    const uri = photoDataUri({ base64: "/9j/4AAQSkZJRg==", mimeType: "image/jpeg" })!;
    expect(updateProfileSchema.safeParse({ photos: [uri] }).success).toBe(true);
  });
  it("appends a pick, but not a duplicate and not past the limit", () => {
    expect(appendPhoto(one, "data:image/jpeg;base64,BBBB")).toEqual([
      ...one,
      "data:image/jpeg;base64,BBBB",
    ]);
    expect(appendPhoto(one, one[0]!)).toBe(one);
    const full = Array.from({ length: MAX_PHOTOS }, (_, i) => `https://x.test/${i}`);
    expect(canAddPhoto(full)).toBe(false);
    expect(canAddPhoto(full.slice(1))).toBe(true);
    expect(appendPhoto(full, "data:image/jpeg;base64,CCCC")).toBe(full);
  });
  it("a draft with every photo removed is a valid edit (zero photos is allowed)", () => {
    const d = { ...draftFromProfile(saved), photos: [] };
    expect(buildPatch(saved, d)).toEqual({ photos: [] });
    expect(validatePatch({ photos: [] })).toEqual({});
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
