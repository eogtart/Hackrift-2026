import {
  MAX_INTERESTS,
  MAX_PHOTOS,
  updateProfileSchema,
  type DeckCard,
  type Gender,
  type ProfileDto,
  type UpdateProfileInput,
} from "@hackrift/shared";

export const BIO_MAX = 500;

/** What the editor lets the user change. Everything else on the profile is shown locked. */
export interface EditDraft {
  displayName: string;
  interestedIn: Gender[];
  bio: string;
  interests: string[];
  photos: string[];
}

export const draftFromProfile = (p: ProfileDto): EditDraft => ({
  displayName: p.displayName,
  interestedIn: [...p.interestedIn],
  bio: p.bio ?? "",
  interests: [...p.interests],
  photos: [...p.photos],
});

export const bioCounter = (bio: string) => `${bio.length}/${BIO_MAX}`;

const sameList = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((v, i) => v === b[i]);

/** Order does not matter for a selection of chips. */
const sameSet = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((v) => b.includes(v));

/** Only the fields that differ from the saved profile, so a save never rewrites (or can fail on) untouched data. */
export function buildPatch(saved: ProfileDto, draft: EditDraft): UpdateProfileInput {
  const patch: UpdateProfileInput = {};
  if (draft.displayName.trim() !== saved.displayName) patch.displayName = draft.displayName.trim();
  if (!sameSet(draft.interestedIn, saved.interestedIn)) patch.interestedIn = draft.interestedIn;
  if (draft.bio.trim() !== (saved.bio ?? "")) patch.bio = draft.bio.trim();
  if (!sameList(draft.interests, saved.interests)) patch.interests = draft.interests;
  if (!sameList(draft.photos, saved.photos)) patch.photos = draft.photos;
  return patch;
}

export const hasChanges = (patch: UpdateProfileInput) => Object.keys(patch).length > 0;

/** Field -> message, using the same schema the server enforces. Empty when the patch is valid (or empty). */
export function validatePatch(patch: UpdateProfileInput): Record<string, string> {
  if (!hasChanges(patch)) return {};
  const res = updateProfileSchema.safeParse(patch);
  if (res.success) return {};
  const errors: Record<string, string> = {};
  for (const issue of res.error.issues) errors[String(issue.path[0] ?? "form")] ??= issue.message;
  return errors;
}

export type ListResult<T> = { ok: true; value: T } | { ok: false; error: string };

/** Adds a photo by URL. Only http(s) images, no duplicates, at most MAX_PHOTOS. */
export function addPhotoUrl(photos: readonly string[], raw: string): ListResult<string[]> {
  const url = raw.trim();
  if (!url) return { ok: false, error: "Enter an image URL." };
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, error: "That is not a valid URL." };
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { ok: false, error: "Use an http(s) link." };
  }
  if (photos.includes(url)) return { ok: false, error: "That photo is already added." };
  if (photos.length >= MAX_PHOTOS)
    return { ok: false, error: `You can add up to ${MAX_PHOTOS} photos.` };
  return { ok: true, value: [...photos, url] };
}

/**
 * What pressing "Add Photo" does: on success the URL (trimmed) is appended and the input is cleared; on failure the
 * list is unchanged, the input is kept so it can be fixed, and `error` says why (invalid, not http(s), duplicate, full).
 */
export function submitPhotoUrl(
  photos: readonly string[],
  raw: string,
): { photos: string[]; input: string; error: string | null } {
  const res = addPhotoUrl(photos, raw);
  return res.ok
    ? { photos: res.value, input: "", error: null }
    : { photos: [...photos], input: raw, error: res.error };
}

/** A profile needs a photo to swipe, so the last one cannot be removed. */
export function removePhoto(photos: readonly string[], url: string): ListResult<string[]> {
  if (photos.length <= 1) return { ok: false, error: "Keep at least one photo." };
  return { ok: true, value: photos.filter((p) => p !== url) };
}

/**
 * pravatar.cc serves 70 JPEG portraits (img=1..70). Not every one suits a student dating profile: some are children,
 * very elderly, costume shots, or have a second person or a camera hiding the face. These are the single-person adult
 * portraits, checked by eye, and the only ones the dummy-photo button picks from.
 */
export const DUMMY_AVATAR_IDS: readonly number[] = [
  5, 8, 9, 10, 11, 12, 13, 14, 15, 16, 19, 20, 23, 25, 26, 27, 28, 30, 31, 32, 33, 34, 35, 36, 38,
  44, 45, 47, 48, 49, 52, 54, 55, 57, 59, 60, 68,
];

/** A JPEG portrait URL (raster, so Android's <Image> can draw it). */
export const avatarUrl = (img: number) => `https://i.pravatar.cc/400?img=${img}`;

/** A random portrait that this profile does not already use. `rand` is injectable for tests. */
export function pickDummyPhoto(
  used: readonly string[],
  rand: () => number = Math.random,
): string | null {
  const free = DUMMY_AVATAR_IDS.filter((id) => !used.includes(avatarUrl(id)));
  if (free.length === 0) return null;
  return avatarUrl(free[Math.min(free.length - 1, Math.floor(rand() * free.length))]!);
}

/** At least one gender must stay selected: the deck is built from it. */
export function limitInterestedIn(next: Gender[]): ListResult<Gender[]> {
  return next.length === 0 ? { ok: false, error: "Pick at least one." } : { ok: true, value: next };
}

export function limitInterests(next: string[]): ListResult<string[]> {
  return next.length > MAX_INTERESTS
    ? { ok: false, error: `Pick up to ${MAX_INTERESTS} interests.` }
    : { ok: true, value: next };
}

/** The user's own profile as other people see it on the swipe deck (no values score: that is per viewer). */
export const profileToCard = (p: ProfileDto): DeckCard => ({
  userId: p.userId,
  displayName: p.displayName,
  age: p.age,
  gender: p.gender,
  university: p.university,
  ...(p.course ? { course: p.course } : {}),
  ...(p.yearOfStudy ? { yearOfStudy: p.yearOfStudy } : {}),
  ...(p.bio ? { bio: p.bio } : {}),
  interests: p.interests,
  photos: p.photos,
  compatibilityScore: null,
  alreadyLiked: false,
});

/** Interest options to offer: the standard list plus anything already on the profile, so nothing is silently dropped. */
export const interestOptions = (standard: readonly string[], current: readonly string[]) => [
  ...standard,
  ...current.filter((c) => !standard.includes(c)),
];
