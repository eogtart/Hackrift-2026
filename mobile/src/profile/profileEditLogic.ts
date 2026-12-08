import {
  MAX_INTERESTS,
  MAX_PHOTOS,
  updateProfileSchema,
  type DeckCard,
  type ProfileDto,
  type UpdateProfileInput,
} from "@hackrift/shared";

export const BIO_MAX = 500;

/** What the editor lets the user change. Everything else on the profile is shown locked. */
export interface EditDraft {
  bio: string;
  interests: string[];
  photos: string[];
}

export const draftFromProfile = (p: ProfileDto): EditDraft => ({
  bio: p.bio ?? "",
  interests: [...p.interests],
  photos: [...p.photos],
});

export const bioCounter = (bio: string) => `${bio.length}/${BIO_MAX}`;

const sameList = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((v, i) => v === b[i]);

/** Only the fields that differ from the saved profile, so a save never rewrites (or can fail on) untouched data. */
export function buildPatch(saved: ProfileDto, draft: EditDraft): UpdateProfileInput {
  const patch: UpdateProfileInput = {};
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

/** A profile needs a photo to swipe, so the last one cannot be removed. */
export function removePhoto(photos: readonly string[], url: string): ListResult<string[]> {
  if (photos.length <= 1) return { ok: false, error: "Keep at least one photo." };
  return { ok: true, value: photos.filter((p) => p !== url) };
}

/** Stable per seed, so a saved dummy photo keeps looking the same. */
export const dummyPhotoUrl = (seed: string) =>
  `https://picsum.photos/seed/${encodeURIComponent(seed)}/400`;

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
});

/** Interest options to offer: the standard list plus anything already on the profile, so nothing is silently dropped. */
export const interestOptions = (standard: readonly string[], current: readonly string[]) => [
  ...standard,
  ...current.filter((c) => !standard.includes(c)),
];
