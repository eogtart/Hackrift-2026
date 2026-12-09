import * as SecureStore from "expo-secure-store";

/**
 * Small key-value store for what must survive a restart (the sign-in tokens, the last mode colour). Native: the OS
 * keychain/keystore through expo-secure-store. The web build uses storage.web.ts (Metro picks it automatically), because
 * expo-secure-store does not exist in a browser.
 */
export const storage = {
  getItem: (key: string): Promise<string | null> => SecureStore.getItemAsync(key),
  setItem: (key: string, value: string): Promise<void> => SecureStore.setItemAsync(key, value),
  removeItem: (key: string): Promise<void> => SecureStore.deleteItemAsync(key),
};
