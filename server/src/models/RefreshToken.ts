import { Schema, model } from "mongoose";

/** Server-side record of issued refresh tokens, enabling rotation + reuse detection. */
const refreshTokenSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    jti: { type: String, required: true, unique: true, select: false },
    family: { type: String, required: true, index: true, select: false },
    expiresAt: { type: Date, required: true },
    revokedAt: Date,
  },
  { timestamps: true },
);
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // TTL cleanup

export const RefreshToken = model("RefreshToken", refreshTokenSchema);
