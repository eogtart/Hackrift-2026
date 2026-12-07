import * as SecureStore from "expo-secure-store";
import type { AuthTokens } from "@hackrift/shared";
import type { TokenStore } from "../api/createClient";

const KEY = "hackrift.tokens";

export async function saveTokens(t: AuthTokens): Promise<void> {
  await SecureStore.setItemAsync(KEY, JSON.stringify(t));
}
export async function loadTokens(): Promise<AuthTokens | null> {
  const raw = await SecureStore.getItemAsync(KEY);
  return raw ? (JSON.parse(raw) as AuthTokens) : null;
}
export async function clearTokens(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY);
}

/** Tokens live in the OS keychain/keystore via expo-secure-store, never in plain storage. */
export const secureTokenStore: TokenStore = {
  load: loadTokens,
  save: saveTokens,
  clear: clearTokens,
};
