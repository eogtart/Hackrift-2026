import type { ApiErrorBody, AuthTokens } from "@hackrift/shared";

/** Platform-free (no React Native imports) so the refresh logic can be unit-tested in Node. */
export interface TokenStore {
  load(): Promise<AuthTokens | null>;
  save(tokens: AuthTokens): Promise<void>;
  clear(): Promise<void>;
}

export interface ClientOptions {
  baseUrl: string;
  store: TokenStore;
  fetchImpl?: typeof fetch;
  /** Called once when the refresh token is rejected and the user must sign in again. */
  onSessionExpired?: () => void;
}

export interface RequestOptions {
  method?: string;
  body?: unknown;
  /** Attach the bearer token and refresh-on-401. Defaults to true. */
  auth?: boolean;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError;

export function createApiClient(opts: ClientOptions) {
  const doFetch = opts.fetchImpl ?? fetch;
  let refreshing: Promise<AuthTokens | null> | null = null;

  const send = (path: string, o: RequestOptions, tokens: AuthTokens | null) =>
    doFetch(`${opts.baseUrl}${path}`, {
      method: o.method ?? "GET",
      headers: {
        "Content-Type": "application/json",
        ...(tokens ? { Authorization: `Bearer ${tokens.accessToken}` } : {}),
      },
      body: o.body === undefined ? undefined : JSON.stringify(o.body),
    });

  async function doRefresh(current: AuthTokens): Promise<AuthTokens | null> {
    const res = await send(
      "/auth/refresh",
      { method: "POST", body: { refreshToken: current.refreshToken } },
      null,
    );
    if (res.status === 401 || res.status === 403) {
      // Refresh token revoked/expired/reused: the session is over.
      await opts.store.clear();
      opts.onSessionExpired?.();
      return null;
    }
    if (!res.ok) throw await toApiError(res); // 5xx etc: keep the session, let the caller retry later
    const { tokens } = (await res.json()) as { tokens: AuthTokens };
    await opts.store.save(tokens);
    return tokens;
  }

  /**
   * Single-flight refresh. Concurrent 401s join the same in-flight refresh, and a 401 that arrives after another
   * request already refreshed (stored access token differs from the one that failed) just retries with the new
   * token. Refresh tokens rotate and reuse revokes the whole family, so parallel refreshes must never happen.
   */
  async function refresh(failedAccessToken: string): Promise<AuthTokens | null> {
    const current = await opts.store.load();
    if (!current) return null;
    if (current.accessToken !== failedAccessToken) return current;
    refreshing ??= doRefresh(current).finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  async function request<T>(path: string, o: RequestOptions = {}): Promise<T> {
    const auth = o.auth ?? true;
    const tokens = auth ? await opts.store.load() : null;
    let res = await send(path, o, tokens);
    if (res.status === 401 && auth && tokens) {
      const fresh = await refresh(tokens.accessToken);
      if (!fresh)
        throw new ApiError(
          401,
          "SESSION_EXPIRED",
          "Your session has expired. Please sign in again.",
        );
      res = await send(path, o, fresh); // one retry only; a second 401 is a real 401
    }
    if (res.status === 204) return undefined as T;
    if (!res.ok) throw await toApiError(res);
    return (await res.json()) as T;
  }

  return {
    request,
    get: <T>(path: string, o: Omit<RequestOptions, "method" | "body"> = {}) => request<T>(path, o),
    post: <T>(path: string, body?: unknown, o: Omit<RequestOptions, "method" | "body"> = {}) =>
      request<T>(path, { ...o, method: "POST", body }),
    put: <T>(path: string, body?: unknown, o: Omit<RequestOptions, "method" | "body"> = {}) =>
      request<T>(path, { ...o, method: "PUT", body }),
    delete: <T>(path: string, o: Omit<RequestOptions, "method" | "body"> = {}) =>
      request<T>(path, { ...o, method: "DELETE" }),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

async function toApiError(res: Response): Promise<ApiError> {
  const data = (await res.json().catch(() => null)) as ApiErrorBody | null;
  const e = data?.error;
  return new ApiError(res.status, e?.code ?? "UNKNOWN", e?.message ?? res.statusText, e?.details);
}
