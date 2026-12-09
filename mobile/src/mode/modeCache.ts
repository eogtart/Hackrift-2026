import { storage } from "../storage/storage";
import type { Mode } from "@hackrift/shared";

// Per user, so a different account on the same phone never starts in the previous person's colours. Not a secret: the
// OS key-value store is just what the app already depends on (no extra native storage module for one word).
const key = (userId: string) => `hackrift.mode.${userId}`;

export async function loadCachedMode(userId: string): Promise<Mode | null> {
  try {
    const v = await storage.getItem(key(userId));
    // "study" is what this was called before the rename to friends: read it as friends.
    if (v === "study") return "friends";
    return v === "friends" || v === "dating" ? v : null;
  } catch {
    return null; // a cache miss only costs one frame in the default colours
  }
}

export async function saveCachedMode(userId: string, mode: Mode): Promise<void> {
  try {
    await storage.setItem(key(userId), mode);
  } catch {
    /* best effort */
  }
}
