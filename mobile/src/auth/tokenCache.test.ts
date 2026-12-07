import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAccessToken, setCachedTokens, subscribeTokens } from "./tokenCache";

const tokens = (n: string) => ({ accessToken: `a-${n}`, refreshToken: `r-${n}`, expiresIn: 900 });
beforeEach(() => setCachedTokens(null));

describe("tokenCache", () => {
  it("returns the latest access token synchronously and null after clearing", () => {
    expect(getAccessToken()).toBeNull();
    setCachedTokens(tokens("1"));
    expect(getAccessToken()).toBe("a-1");
    setCachedTokens(tokens("2"));
    expect(getAccessToken()).toBe("a-2");
    setCachedTokens(null);
    expect(getAccessToken()).toBeNull();
  });

  it("notifies subscribers on every change until they unsubscribe", () => {
    const fn = vi.fn();
    const off = subscribeTokens(fn);
    setCachedTokens(tokens("1"));
    setCachedTokens(null);
    expect(fn.mock.calls.map((c) => c[0]?.accessToken ?? null)).toEqual(["a-1", null]);
    off();
    setCachedTokens(tokens("3"));
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
