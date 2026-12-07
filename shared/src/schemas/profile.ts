import { z } from "zod";
import { GENDERS, UNIVERSITIES } from "../constants";

export const profileInputSchema = z.object({
  displayName: z.string().trim().min(1).max(50),
  birthDate: z.coerce.date(),
  gender: z.enum(GENDERS),
  interestedIn: z.array(z.enum(GENDERS)).min(1),
  university: z.enum(UNIVERSITIES),
  course: z.string().trim().max(100).optional(),
  yearOfStudy: z.number().int().min(1).max(8).optional(),
  bio: z.string().trim().max(500).optional(),
  photoUrls: z.array(z.string().url()).max(6).default([]),
});
export type ProfileInput = z.infer<typeof profileInputSchema>;
