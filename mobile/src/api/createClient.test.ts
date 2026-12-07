import type { AuthTokens } from "@hackrift/shared";
import { describe, expect, it, vi } from "vitest";
import { ApiError, createApiClient, type TokenStore } from "./createClient";

const tokens = (n: number): AuthTokens => ({
  accessToken: `access-${n}`,
  refreshToken: `refresh-${n}`,
  expiresIn: 900,
});

function memoryStore(initial: AuthTokens | null): TokenStore & { current: AuthTokens | null } {
  const s = {
    current: initial,
    load: async () => s.current,
    save: async (t: AuthTokens) => void (s.current = t),
    clear: async () => void (s.current = null),
  };
  return s;
}

/** Fake API: only the access token `valid` is accepted; /auth/refresh rotates to the next token after a delay. */
function fakeServer(opts: { refreshStatus?: number; refreshDelayMs?: number } = {}) {
  const valid = "access-2";
  const refreshCalls: string[] = [];
  const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    const json = (status: number, body: unknown) =>
      new Response(status === 204 ? null : JSON.stringify(body), { status });
    if (u.endsWith("/auth/refresh")) {
      refreshCalls.push(JSON.parse(String(init?.body)).refreshToken);
      await new Promise((r) => setTimeout(r, opts.refreshDelayMs ?? 20));
      if (opts.refreshStatus && opts.refreshStatus !== 200) {
        return json(opts.refreshStatus, { error: { code: "UNAUTHORIZED", message: "no" } });
      }
      return json(200, { tokens: tokens(2) });
    }
    const auth = (init?.headers as Record<string, string>).Authorization;
    if (auth !== `Bearer ${valid}`)
      return json(401, { error: { code: "UNAUTHORIZED", message: "expired" } });
    if (u.endsWith("/nothing")) return json(204, null);
    if (u.endsWith("/boom"))
      return json(400, {
        error: { code: "VALIDATION_ERROR", message: "bad", details: [{ path: "x" }] },
      });
    return json(200, { ok: true, auth });
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, refreshCalls, fetchMock: fetchImpl };
}

const make = (
  store: TokenStore,
  server: { fetchImpl: typeof fetch },
  onSessionExpired = vi.fn(),
) => ({
  api: createApiClient({
    baseUrl: "http://x/api/v1",
    store,
    fetchImpl: server.fetchImpl,
    onSessionExpired,
  }),
  onSessionExpired,
});

describe("api client: auth + refresh", () => {
  it("attaches the bearer token", async () => {
    const store = memoryStore(tokens(2));
    const { api } = make(store, fakeServer());
    expect(await api.get<{ auth: string }>("/me")).toMatchObject({ auth: "Bearer access-2" });
  });

  it("refreshes on 401, saves the rotated tokens and retries once", async () => {
    const store = memoryStore(tokens(1)); // stale access token
    const server = fakeServer();
    const { api } = make(store, server);
    expect(await api.get("/me")).toMatchObject({ ok: true });
    expect(server.refreshCalls).toEqual(["refresh-1"]);
    expect(store.current).toEqual(tokens(2));
  });

  it("queues concurrent 401s behind ONE refresh (no parallel refresh race)", async () => {
    const store = memoryStore(tokens(1));
    const server = fakeServer({ refreshDelayMs: 60 });
    const { api } = make(store, server);
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, i) => api.get<{ ok: boolean }>(`/r${i}`)),
    );
    expect(results.every((r) => r.ok)).toBe(true);
    expect(server.refreshCalls).toHaveLength(1); // reuse of a rotated refresh token would revoke the session
  });

  it("a 401 that arrives after another request already refreshed reuses the stored token", async () => {
    const store = memoryStore(tokens(1));
    const server = fakeServer({ refreshDelayMs: 5 });
    const { api } = make(store, server);
    await api.get("/first"); // refreshes: store now holds access-2
    store.current = tokens(2);
    // simulate a request that was sent with access-1 before the refresh and only now gets its 401 back
    const late = createApiClient({
      baseUrl: "http://x/api/v1",
      store: {
        ...store,
        load: vi.fn().mockResolvedValueOnce(tokens(1)).mockResolvedValue(tokens(2)),
      },
      fetchImpl: server.fetchImpl,
    });
    expect(await late.get("/late")).toMatchObject({ ok: true });
    expect(server.refreshCalls).toHaveLength(1); // still just the first refresh
  });

  it("ends the session once when the refresh token is rejected, failing all queued requests", async () => {
    const store = memoryStore(tokens(1));
    const server = fakeServer({ refreshStatus: 401 });
    const { api, onSessionExpired } = make(store, server);
    const results = await Promise.allSettled([api.get("/a"), api.get("/b"), api.get("/c")]);
    for (const r of results) {
      expect(r.status).toBe("rejected");
      expect((r as PromiseRejectedResult).reason).toMatchObject({
        status: 401,
        code: "SESSION_EXPIRED",
      });
    }
    expect(server.refreshCalls).toHaveLength(1);
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
    expect(store.current).toBeNull();
  });

  it("keeps the session when refresh fails for a non-auth reason (server error / offline)", async () => {
    const store = memoryStore(tokens(1));
    const { api, onSessionExpired } = make(store, fakeServer({ refreshStatus: 503 }));
    await expect(api.get("/me")).rejects.toMatchObject({ status: 503 });
    expect(store.current).toEqual(tokens(1));
    expect(onSessionExpired).not.toHaveBeenCalled();
    const offline = createApiClient({
      baseUrl: "http://x",
      store: memoryStore(tokens(1)),
      fetchImpl: (async () => {
        throw new TypeError("Network request failed");
      }) as typeof fetch,
    });
    await expect(offline.get("/me")).rejects.toThrow("Network request failed");
  });

  it("does not attach tokens or refresh for auth:false calls", async () => {
    const store = memoryStore(tokens(1));
    const server = fakeServer();
    const { api } = make(store, server);
    await expect(api.post("/auth/login", {}, { auth: false })).rejects.toBeInstanceOf(ApiError);
    expect(server.refreshCalls).toHaveLength(0);
  });

  it("maps server error bodies to ApiError and handles 204", async () => {
    const { api } = make(memoryStore(tokens(2)), fakeServer());
    await expect(api.get("/boom")).rejects.toMatchObject({
      status: 400,
      code: "VALIDATION_ERROR",
      details: [{ path: "x" }],
    });
    expect(await api.delete("/nothing")).toBeUndefined();
  });
});
