import { Schema, model } from "mongoose";
import { GENDERS, UNIVERSITIES } from "@hackrift/shared";

const profileSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    displayName: { type: String, required: true, trim: true, maxlength: 50 },
    birthDate: { type: Date, required: true },
    gender: { type: String, enum: GENDERS, required: true },
    interestedIn: { type: [{ type: String, enum: GENDERS }], default: [] },
    university: { type: String, enum: UNIVERSITIES, required: true },
    course: { type: String, trim: true, maxlength: 100 },
    yearOfStudy: { type: Number, min: 1, max: 8 },
    bio: { type: String, trim: true, maxlength: 500 },
    photoUrls: { type: [String], default: [] },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

// Discovery queries: active profiles filtered by gender / university.
profileSchema.index({ isActive: 1, gender: 1, university: 1 });
profileSchema.index({ university: 1 });

export const Profile = model("Profile", profileSchema);
