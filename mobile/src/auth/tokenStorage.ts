import { storage } from "../storage/storage";
import type { AuthTokens } from "@hackrift/shared";
import type { TokenStore } from "../api/createClient";
import { getCachedTokens, setCachedTokens } from "./tokenCache";

const KEY = "hackrift.tokens";

export async function saveTokens(t: AuthTokens): Promise<void> {
  await storage.setItem(KEY, JSON.stringify(t));
  setCachedTokens(t); // immediately visible to the socket, and listeners are told
}
export async function loadTokens(): Promise<AuthTokens | null> {
  const cached = getCachedTokens();
  if (cached) return cached;
  const raw = await storage.getItem(KEY);
  const tokens = raw ? (JSON.parse(raw) as AuthTokens) : null;
  if (tokens) setCachedTokens(tokens);
  return tokens;
}
export async function clearTokens(): Promise<void> {
  setCachedTokens(null);
  await storage.removeItem(KEY);
}

/** Tokens live in the OS keychain/keystore via expo-secure-store on a phone, and in localStorage in a browser (see storage/). */
export const secureTokenStore: TokenStore = {
  load: loadTokens,
  save: saveTokens,
  clear: clearTokens,
};
