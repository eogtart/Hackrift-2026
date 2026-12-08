import { Schema, model } from "mongoose";
import {
  DEFAULT_MODE,
  GENDERS,
  MAX_YEAR_OF_STUDY,
  MIN_YEAR_OF_STUDY,
  MODES,
  UNIVERSITIES,
} from "@hackrift/shared";

const profileSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    displayName: { type: String, required: true, trim: true, maxlength: 50 },
    birthDate: { type: Date, required: true },
    gender: { type: String, enum: GENDERS, required: true },
    interestedIn: { type: [{ type: String, enum: GENDERS }], default: [] },
    university: { type: String, enum: UNIVERSITIES, required: true },
    mode: { type: String, enum: MODES, default: DEFAULT_MODE },
    course: { type: String, trim: true, maxlength: 100 },
    yearOfStudy: { type: Number, min: MIN_YEAR_OF_STUDY, max: MAX_YEAR_OF_STUDY },
    bio: { type: String, trim: true, maxlength: 500 },
    interests: { type: [String], default: [] },
    photos: { type: [String], default: [] },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

// Discovery queries: active profiles filtered by gender / university.
profileSchema.index({ isActive: 1, gender: 1, university: 1 });
profileSchema.index({ isActive: 1, gender: 1, interestedIn: 1 }); // deck: mutual preference filter
profileSchema.index({ university: 1 });
// The deck only ever looks inside one mode's active pool. (`isActive` is this app's "discoverable" flag.)
profileSchema.index({ mode: 1, isActive: 1 });
// Filtered decks (university / year of study) inside one mode.
profileSchema.index({ mode: 1, university: 1, yearOfStudy: 1 });

export const Profile = model("Profile", profileSchema);
