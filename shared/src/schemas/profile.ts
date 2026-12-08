import { z } from "zod";
import {
  DEFAULT_MODE,
  GENDERS,
  MAX_INTEREST_LENGTH,
  MAX_INTERESTS,
  MAX_PHOTOS,
  MAX_YEAR_OF_STUDY,
  MIN_AGE,
  MIN_YEAR_OF_STUDY,
  MODES,
  UNIVERSITIES,
} from "../constants";

/** Longest data-URI photo accepted, in characters (about 1.1 MB of image). Six of them still fit the server's 10 MB body limit. */
export const MAX_PHOTO_DATA_URI_LENGTH = 1_500_000;
/** Longest http(s) photo link. */
export const MAX_PHOTO_URL_LENGTH = 2048;
const DATA_IMAGE_URI =
  /^data:image\/(?:jpeg|jpg|png|webp|gif|heic|heif);base64,[A-Za-z0-9+/]+={0,2}$/i;

/**
 * One profile photo: either an http(s) URL (any link, with or without a file extension; this is what seeded accounts
 * use) or a base64 data URI of an image (what the gallery picker produces, stored in the profile itself). Other schemes
 * (javascript:, file:, ftp:, data:text/html ...) are refused.
 */
export const photoUrlSchema = z
  .string()
  .trim()
  .max(MAX_PHOTO_DATA_URI_LENGTH, "That photo is too large")
  .superRefine((v, ctx) => {
    if (/^data:/i.test(v)) {
      if (!DATA_IMAGE_URI.test(v))
        ctx.addIssue({ code: "custom", message: "Photos must be image files" });
      return;
    }
    if (v.length > MAX_PHOTO_URL_LENGTH)
      return void ctx.addIssue({ code: "custom", message: "That link is too long" });
    if (!/^https?:\/\//i.test(v) || !z.string().url().safeParse(v).success)
      ctx.addIssue({ code: "custom", message: "Photo links must start with http:// or https://" });
  });

/** Whole years between birthDate and now (UTC calendar). */
export function ageFromBirthDate(birthDate: Date | string, now: Date = new Date()): number {
  const b = new Date(birthDate);
  let age = now.getUTCFullYear() - b.getUTCFullYear();
  const beforeBirthday =
    now.getUTCMonth() < b.getUTCMonth() ||
    (now.getUTCMonth() === b.getUTCMonth() && now.getUTCDate() < b.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age;
}

/**
 * Interest tags: trimmed, 1 to 25 characters, at most 15, and no two the same ignoring case ("Coffee" and "coffee" are
 * one tag, so the second is rejected rather than silently dropped).
 */
export const interestsSchema = z
  .array(
    z
      .string()
      .trim()
      .min(1, "Tags cannot be empty")
      .max(MAX_INTEREST_LENGTH, `Tags can be up to ${MAX_INTEREST_LENGTH} characters`),
  )
  .max(MAX_INTERESTS, `You can add up to ${MAX_INTERESTS} interests`)
  .superRefine((tags, ctx) => {
    const seen = new Set<string>();
    tags.forEach((t, i) => {
      const key = t.toLowerCase();
      if (seen.has(key))
        ctx.addIssue({ code: "custom", path: [i], message: `"${t}" is listed twice` });
      seen.add(key);
    });
  });

export const profileSchema = z.object({
  displayName: z.string().trim().min(1, "Required").max(50),
  birthDate: z.coerce
    .date({ invalid_type_error: "Use a valid date (YYYY-MM-DD)" })
    .refine((d) => ageFromBirthDate(d) >= MIN_AGE, `You must be at least ${MIN_AGE}`)
    .refine((d) => ageFromBirthDate(d) <= 100, "Enter a valid birth date"),
  gender: z.enum(GENDERS),
  interestedIn: z.array(z.enum(GENDERS)).min(1, "Pick at least one").max(GENDERS.length),
  university: z.enum(UNIVERSITIES),
  /** Friends (default) or dating. Chosen at setup and switchable later; decides whose profiles you see. */
  mode: z.enum(MODES).default(DEFAULT_MODE),
  course: z.string().trim().max(100).optional(),
  /** 1 to 4 = Year 1 to Year 4, 5 = Graduate. */
  yearOfStudy: z.number().int().min(MIN_YEAR_OF_STUDY).max(MAX_YEAR_OF_STUDY).optional(),
  bio: z.string().trim().max(500).optional(),
  interests: interestsSchema.default([]),
  /** URLs only: real uploads are a later phase. */
  photos: z.array(photoUrlSchema).max(MAX_PHOTOS).default([]),
});
export type ProfileInput = z.infer<typeof profileSchema>;
/** Input type before defaults/coercion are applied (what a form holds). */
export type ProfileFormInput = z.input<typeof profileSchema>;

/**
 * PUT /profile/me: the fields a user may change after signing up. Everything else (birth date, gender, university,
 * course, year) is locked (`mode` can be switched): sending it is a 400 rather than being silently ignored, so a client cannot believe a locked
 * field was saved. `photos`, when present, may be empty: a profile without photos shows a default avatar.
 */
export const updateProfileSchema = profileSchema
  .pick({
    displayName: true,
    interestedIn: true,
    mode: true,
    bio: true,
    interests: true,
    photos: true,
  })
  .extend({ photos: z.array(photoUrlSchema).max(MAX_PHOTOS) })
  .partial()
  .strict()
  .refine((o) => Object.keys(o).length > 0, "Provide at least one field to update");
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

/** The fields {@link updateProfileSchema} accepts, for clients that render the rest as locked. */
export const EDITABLE_PROFILE_FIELDS = [
  "displayName",
  "interestedIn",
  "mode",
  "bio",
  "interests",
  "photos",
] as const;

/** Required for swiping: displayName, birthDate, gender and university. Photos are optional (a default avatar is shown). */
export function missingProfileFields(p: {
  displayName?: string | null;
  birthDate?: unknown;
  gender?: string | null;
  university?: string | null;
  photos?: readonly string[] | null;
}): string[] {
  const missing: string[] = [];
  if (!p.displayName?.trim()) missing.push("displayName");
  if (!p.birthDate) missing.push("birthDate");
  if (!p.gender) missing.push("gender");
  if (!p.university) missing.push("university");
  return missing;
}
export const isProfileComplete = (p: Parameters<typeof missingProfileFields>[0]) =>
  missingProfileFields(p).length === 0;

/** The caller's own profile as returned by /profile endpoints. */
export interface ProfileDto extends Omit<ProfileInput, "birthDate"> {
  userId: string;
  /** ISO date (YYYY-MM-DD). */
  birthDate: string;
  age: number;
  profileComplete: boolean;
}

/** What other users see on a swipe card: no email, no birth date. */
export interface DeckCard {
  userId: string;
  displayName: string;
  age: number;
  gender: ProfileInput["gender"];
  university: ProfileInput["university"];
  course?: string;
  yearOfStudy?: number;
  bio?: string;
  interests: string[];
  photos: string[];
  /** 0-100 values compatibility with the caller, or null when either of you has not completed the values interview. */
  compatibilityScore: number | null;
  /** True when the caller already has a pending (one-sided) like on this person in their current mode. */
  alreadyLiked: boolean;
}
