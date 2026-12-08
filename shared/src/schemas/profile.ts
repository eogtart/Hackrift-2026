import { z } from "zod";
import {
  DEFAULT_MODE,
  GENDERS,
  MAX_INTERESTS,
  MAX_PHOTOS,
  MIN_AGE,
  MODES,
  UNIVERSITIES,
} from "../constants";

/**
 * One profile photo: any http(s) URL, with or without a file extension (CDN links such as
 * https://images.example.com/abc?w=400&sig=1 are fine). Other schemes (javascript:, data:, file:, ftp:) are refused.
 * Capped at 2048 characters because the partner photo in the match payload has the same cap.
 */
export const photoUrlSchema = z
  .string()
  .trim()
  .max(2048, "That link is too long")
  .url("Enter a valid image URL")
  .refine((u) => /^https?:\/\//i.test(u), "Photo links must start with http:// or https://");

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
  yearOfStudy: z.number().int().min(1).max(8).optional(),
  bio: z.string().trim().max(500).optional(),
  interests: z.array(z.string().trim().min(1).max(30)).max(MAX_INTERESTS).default([]),
  /** URLs only: real uploads are a later phase. */
  photos: z.array(photoUrlSchema).max(MAX_PHOTOS).default([]),
});
export type ProfileInput = z.infer<typeof profileSchema>;
/** Input type before defaults/coercion are applied (what a form holds). */
export type ProfileFormInput = z.input<typeof profileSchema>;

/**
 * PUT /profile/me: the fields a user may change after signing up. Everything else (birth date, gender, university,
 * course, year) is locked (`mode` can be switched): sending it is a 400 rather than being silently ignored, so a client cannot believe a locked
 * field was saved. `photos`, when present, must keep at least one photo, because a
 * profile without one cannot swipe.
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
  .extend({ photos: z.array(photoUrlSchema).min(1, "Keep at least one photo").max(MAX_PHOTOS) })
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

/** Required for swiping: displayName, birthDate, gender, university and at least one photo. */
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
  if (!p.photos?.length) missing.push("photos");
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
