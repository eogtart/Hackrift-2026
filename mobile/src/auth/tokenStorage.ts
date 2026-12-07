import * as SecureStore from "expo-secure-store";
import type { AuthTokens } from "@hackrift/shared";
import type { TokenStore } from "../api/createClient";
import { getCachedTokens, setCachedTokens } from "./tokenCache";

const KEY = "hackrift.tokens";

export async function saveTokens(t: AuthTokens): Promise<void> {
  await SecureStore.setItemAsync(KEY, JSON.stringify(t));
  setCachedTokens(t); // immediately visible to the socket, and listeners are told
}
export async function loadTokens(): Promise<AuthTokens | null> {
  const cached = getCachedTokens();
  if (cached) return cached;
  const raw = await SecureStore.getItemAsync(KEY);
  const tokens = raw ? (JSON.parse(raw) as AuthTokens) : null;
  if (tokens) setCachedTokens(tokens);
  return tokens;
}
export async function clearTokens(): Promise<void> {
  setCachedTokens(null);
  await SecureStore.deleteItemAsync(KEY);
}

/** Tokens live in the OS keychain/keystore via expo-secure-store, never in plain storage. */
export const secureTokenStore: TokenStore = {
  load: loadTokens,
  save: saveTokens,
  clear: clearTokens,
};
