import { Schema, model } from "mongoose";
import { DELETION_STATUSES } from "@hackrift/shared";

const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    emailVerified: { type: Boolean, default: false },
    emailVerifiedAt: Date,
    // PDPA
    pdpaConsentAt: { type: Date, required: true },
    pdpaConsentVersion: { type: String, required: true },
    deletion: {
      status: { type: String, enum: DELETION_STATUSES, default: "none" },
      requestedAt: Date,
      scheduledFor: Date,
      completedAt: Date,
    },
    lastLoginAt: Date,
    /**
     * Expo push token of the device the user last signed in on. A token belongs to ONE user (unique, so a shared
     * phone cannot notify the previous owner). Never selected by default: it is a device identifier and is not
     * part of any public projection or the data export.
     */
    pushToken: { type: String, select: false, unique: true, sparse: true },
    /** Set when the account is soft-deleted (PII anonymised). Treat deletedAt != null as gone. */
    deletedAt: Date,
  },
  { timestamps: true },
);

// Used by the purge job to find accounts due for hard deletion.
userSchema.index(
  { "deletion.scheduledFor": 1 },
  { partialFilterExpression: { "deletion.status": "requested" } },
);

export const User = model("User", userSchema);
