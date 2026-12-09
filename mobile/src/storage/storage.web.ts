/**
 * Web version of storage.ts: the browser's localStorage. Unlike the keychain it is readable by any script on the page,
 * which is the usual trade-off for a browser app; it is also unavailable in some private modes, so every call is
 * guarded and a failure just means "not stored".
 */
const ls = (): Storage | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null; // access denied (blocked cookies / storage)
  }
};

export const storage = {
  getItem: async (key: string): Promise<string | null> => {
    try {
      return ls()?.getItem(key) ?? null;
    } catch {
      return null;
    }
  },
  setItem: async (key: string, value: string): Promise<void> => {
    try {
      ls()?.setItem(key, value);
    } catch {
      /* quota or private mode: the session just will not survive a reload */
    }
  },
  removeItem: async (key: string): Promise<void> => {
    try {
      ls()?.removeItem(key);
    } catch {
      /* nothing to remove */
    }
  },
};
