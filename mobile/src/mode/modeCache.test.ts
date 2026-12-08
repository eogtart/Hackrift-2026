import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const store = new Map<string, string>();
  return {
    store,
    get: vi.fn(async (k: string) => store.get(k) ?? null),
    set: vi.fn(async (k: string, v: string) => void store.set(k, v)),
  };
});
vi.mock("expo-secure-store", () => ({ getItemAsync: h.get, setItemAsync: h.set }));
import { loadCachedMode, saveCachedMode } from "./modeCache";

beforeEach(() => {
  h.store.clear();
  h.get.mockClear();
  h.set.mockClear();
});

describe("modeCache", () => {
  it('reads a cached "study" (the old name) as friends', async () => {
    h.store.set("hackrift.mode.u9", "study");
    expect(await loadCachedMode("u9")).toBe("friends");
  });
  it("round-trips a mode, per user", async () => {
    await saveCachedMode("u1", "dating");
    await saveCachedMode("u2", "friends");
    expect(await loadCachedMode("u1")).toBe("dating");
    expect(await loadCachedMode("u2")).toBe("friends");
    expect(await loadCachedMode("u3")).toBeNull();
  });
  it("uses a key that is valid for the keystore (letters, digits, . - _)", async () => {
    await saveCachedMode("6b16e1d2b57211d15f380754", "friends");
    for (const k of h.store.keys()) expect(k).toMatch(/^[A-Za-z0-9._-]+$/);
  });
  it("ignores a corrupt value and survives a failing keystore", async () => {
    h.store.set("hackrift.mode.u1", "buddies");
    expect(await loadCachedMode("u1")).toBeNull();
    h.get.mockRejectedValueOnce(new Error("keystore locked"));
    expect(await loadCachedMode("u1")).toBeNull();
    h.set.mockRejectedValueOnce(new Error("keystore locked"));
    await expect(saveCachedMode("u1", "dating")).resolves.toBeUndefined();
  });
});
