import { Types } from "mongoose";
import {
  ageFromBirthDate,
  isProfileComplete,
  type ProfileDto,
  type ProfileInput,
  type UpdateProfileInput,
} from "@hackrift/shared";
import { Profile, User } from "../models";
import { modeOf } from "../utils/mode";
import { AppError } from "../utils/errors";

const OPTIONAL_SCALARS = ["course", "yearOfStudy", "bio"] as const;

/** Tokens outlive deletion by up to 15 minutes, so profile writes re-check the account. */
export async function assertActiveUser(userId: string): Promise<void> {
  if (!(await User.exists({ _id: userId, deletedAt: null }))) {
    throw AppError.unauthorized("Account unavailable");
  }
}

interface ProfileLike {
  userId: Types.ObjectId;
  displayName: string;
  birthDate: Date;
  gender: string;
  interestedIn: string[];
  university: string;
  mode?: string | null;
  course?: string | null;
  yearOfStudy?: number | null;
  bio?: string | null;
  interests?: string[];
  photos?: string[];
}

export function toDto(p: ProfileLike): ProfileDto {
  return {
    userId: String(p.userId),
    displayName: p.displayName,
    birthDate: p.birthDate.toISOString().slice(0, 10),
    age: ageFromBirthDate(p.birthDate),
    gender: p.gender as ProfileDto["gender"],
    interestedIn: p.interestedIn as ProfileDto["interestedIn"],
    university: p.university as ProfileDto["university"],
    mode: modeOf(p),
    ...(p.course ? { course: p.course } : {}),
    ...(p.yearOfStudy ? { yearOfStudy: p.yearOfStudy } : {}),
    ...(p.bio ? { bio: p.bio } : {}),
    interests: p.interests ?? [],
    photos: p.photos ?? [],
    profileComplete: isProfileComplete(p),
  };
}

/** POST /profile: create or fully replace. Optional scalars that are omitted are cleared. */
export async function upsertProfile(
  userId: string,
  input: ProfileInput,
): Promise<{ profile: ProfileDto; created: boolean }> {
  await assertActiveUser(userId);
  const unset = Object.fromEntries(
    OPTIONAL_SCALARS.filter((k) => input[k] === undefined).map((k) => [k, ""]),
  );
  const res = await Profile.findOneAndUpdate(
    { userId: new Types.ObjectId(userId) },
    { $set: input, ...(Object.keys(unset).length ? { $unset: unset } : {}) },
    { upsert: true, new: true, runValidators: true, includeResultMetadata: true },
  );
  return {
    profile: toDto(res.value as unknown as ProfileLike),
    created: !res.lastErrorObject?.updatedExisting,
  };
}

export async function getMyProfile(userId: string): Promise<ProfileDto> {
  const p = await Profile.findOne({ userId }).lean();
  if (!p) throw AppError.notFound("Profile not found. Create it with POST /profile");
  return toDto(p as unknown as ProfileLike);
}

/** PUT /profile/me: partial update of an existing profile. */
export async function updateProfile(
  userId: string,
  patch: UpdateProfileInput,
): Promise<ProfileDto> {
  await assertActiveUser(userId);
  const p = await Profile.findOneAndUpdate(
    { userId },
    { $set: patch },
    { new: true, runValidators: true },
  ).lean();
  if (!p) throw AppError.notFound("Profile not found. Create it with POST /profile");
  return toDto(p as unknown as ProfileLike);
}
