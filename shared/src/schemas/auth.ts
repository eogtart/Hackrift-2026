import { z } from "zod";

export const emailSchema = z.string().trim().toLowerCase().email().max(254);
export const passwordSchema = z.string().min(10, "Min 10 characters").max(128);

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  /** PDPA: user must explicitly consent; server stamps the timestamp. */
  pdpaConsent: z.literal(true, { errorMap: () => ({ message: "PDPA consent is required" }) }),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const refreshSchema = z.object({ refreshToken: z.string().min(20) });
export type RefreshInput = z.infer<typeof refreshSchema>;

export const logoutSchema = refreshSchema;
export type LogoutInput = z.infer<typeof logoutSchema>;

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  /** Access token lifetime in seconds. */
  expiresIn: number;
}

export interface PublicUser {
  id: string;
  email: string;
  emailVerified: boolean;
}

export interface AuthResponse {
  user: PublicUser;
  tokens: AuthTokens;
}
