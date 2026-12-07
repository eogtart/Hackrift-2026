import { randomUUID } from "node:crypto";
import type {
  AuthResponse,
  AuthTokens,
  LoginInput,
  PublicUser,
  RegisterInput,
} from "@hackrift/shared";
import { env } from "../config/env";
import { RefreshToken, User } from "../models";
import { AppError } from "../utils/errors";
import {
  accessTtlSeconds,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../utils/jwt";
import { burnPasswordCheck, hashPassword, verifyPassword } from "../utils/password";

const toPublic = (u: { _id: unknown; email: string; emailVerified: boolean }): PublicUser => ({
  id: String(u._id),
  email: u.email,
  emailVerified: u.emailVerified,
});

async function issueTokens(userId: string, family: string = randomUUID()): Promise<AuthTokens> {
  const jti = randomUUID();
  await RefreshToken.create({
    userId,
    jti,
    family,
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000),
  });
  return {
    accessToken: signAccessToken(userId),
    refreshToken: signRefreshToken(userId, jti, family),
    expiresIn: accessTtlSeconds(),
  };
}

export async function register(input: RegisterInput): Promise<AuthResponse> {
  if (await User.exists({ email: input.email }))
    throw AppError.conflict("Email already registered");
  const user = await User.create({
    email: input.email,
    passwordHash: await hashPassword(input.password),
    pdpaConsentAt: new Date(),
    pdpaConsentVersion: env.PDPA_CONSENT_VERSION,
  });
  // TODO(Phase 1.5): send email verification link; emailVerified stays false until confirmed.
  return { user: toPublic(user), tokens: await issueTokens(String(user._id)) };
}

export async function login(input: LoginInput): Promise<AuthResponse> {
  const user = await User.findOne({ email: input.email }).select("+passwordHash");
  if (!user) {
    await burnPasswordCheck(input.password);
    throw AppError.unauthorized("Invalid email or password");
  }
  if (!(await verifyPassword(user.passwordHash, input.password)))
    throw AppError.unauthorized("Invalid email or password");
  if (user.deletion?.status && user.deletion.status !== "none")
    throw AppError.forbidden("Account is pending deletion");
  user.lastLoginAt = new Date();
  await user.save();
  return { user: toPublic(user), tokens: await issueTokens(String(user._id)) };
}

/** Rotates the refresh token. Presenting an already-used token revokes the whole family (theft signal). */
export async function refresh(refreshToken: string): Promise<AuthTokens> {
  const payload = verifyRefreshToken(refreshToken);
  const claimed = await RefreshToken.findOneAndUpdate(
    { jti: payload.jti, revokedAt: { $exists: false } },
    { revokedAt: new Date() },
  );
  if (!claimed) {
    await RefreshToken.updateMany(
      { family: payload.family, revokedAt: { $exists: false } },
      { revokedAt: new Date() },
    );
    throw AppError.unauthorized("Refresh token no longer valid");
  }
  const user = await User.findById(payload.sub).select("deletion");
  if (!user || (user.deletion?.status && user.deletion.status !== "none"))
    throw AppError.unauthorized("Account unavailable");
  return issueTokens(payload.sub, payload.family);
}

/** Idempotent: revokes the token's family; invalid tokens are ignored. */
export async function logout(refreshToken: string): Promise<void> {
  try {
    const { family } = verifyRefreshToken(refreshToken);
    await RefreshToken.updateMany(
      { family, revokedAt: { $exists: false } },
      { revokedAt: new Date() },
    );
  } catch {
    /* already invalid -> nothing to revoke */
  }
}
