import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "../config/env";
import { AppError } from "./errors";

export interface AccessPayload {
  sub: string;
  typ: "access";
}
export interface RefreshPayload {
  sub: string;
  jti: string;
  family: string;
  typ: "refresh";
}

export function signAccessToken(userId: string): string {
  const payload: AccessPayload = { sub: userId, typ: "access" };
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.ACCESS_TOKEN_TTL as SignOptions["expiresIn"],
  });
}

export function signRefreshToken(userId: string, jti: string, family: string): string {
  const payload: RefreshPayload = { sub: userId, jti, family, typ: "refresh" };
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, {
    expiresIn: `${env.REFRESH_TOKEN_TTL_DAYS}d` as SignOptions["expiresIn"],
  });
}

export function verifyAccessToken(token: string): AccessPayload {
  try {
    const p = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessPayload;
    if (p.typ !== "access") throw new Error("wrong type");
    return p;
  } catch {
    throw AppError.unauthorized("Invalid or expired access token");
  }
}

export function verifyRefreshToken(token: string): RefreshPayload {
  try {
    const p = jwt.verify(token, env.JWT_REFRESH_SECRET) as RefreshPayload;
    if (p.typ !== "refresh") throw new Error("wrong type");
    return p;
  } catch {
    throw AppError.unauthorized("Invalid or expired refresh token");
  }
}

/** Seconds until the access token expires (for client convenience). */
export function accessTtlSeconds(): number {
  const decoded = jwt.decode(signAccessToken("0")) as { iat: number; exp: number };
  return decoded.exp - decoded.iat;
}
