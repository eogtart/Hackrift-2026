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

/** Image types the server accepts in a photo data URI (see photoUrlSchema). Anything else is stored as JPEG. */
const DATA_URI_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
]);

/** The part of an expo-image-picker asset the profile cares about. */
export interface PickedAsset {
  base64?: string | null;
  mimeType?: string | null;
}

/**
 * A gallery pick as a base64 data URI, which renders in <Image> at once and is stored in the profile itself (no cloud
 * storage). Null when the picker returned no data.
 */
export function photoDataUri(asset: PickedAsset): string | null {
  if (!asset.base64) return null;
  const type = asset.mimeType?.toLowerCase();
  return `data:${type && DATA_URI_TYPES.has(type) ? type : "image/jpeg"};base64,${asset.base64}`;
}

export const canAddPhoto = (photos: readonly string[]) => photos.length < MAX_PHOTOS;

/** Appends a picked photo unless the list is full or it is already there. Same array when nothing changed. */
export function appendPhoto(photos: string[], uri: string): string[] {
  return !canAddPhoto(photos) || photos.includes(uri) ? photos : [...photos, uri];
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
