import type { ApiErrorBody, AuthTokens } from "@hackrift/shared";
import { API_URL } from "../config";
import { clearTokens, loadTokens, saveTokens } from "../auth/tokenStorage";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

let refreshing: Promise<AuthTokens | null> | null = null;

async function refreshTokens(): Promise<AuthTokens | null> {
  refreshing ??= (async () => {
    const current = await loadTokens();
    if (!current) return null;
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: current.refreshToken }),
    });
    if (!res.ok) {
      await clearTokens();
      return null;
    }
    const { tokens } = (await res.json()) as { tokens: AuthTokens };
    await saveTokens(tokens);
    return tokens;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/** JSON fetch wrapper: attaches bearer token, retries once after a 401 via refresh-token rotation. */
export async function api<T>(
  path: string,
  init: { method?: string; body?: unknown; auth?: boolean } = {},
): Promise<T> {
  const { method = "GET", body, auth = true } = init;
  const send = async (tokens: AuthTokens | null) =>
    fetch(`${API_URL}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(auth && tokens ? { Authorization: `Bearer ${tokens.accessToken}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  let res = await send(auth ? await loadTokens() : null);
  if (res.status === 401 && auth) {
    const fresh = await refreshTokens();
    if (fresh) res = await send(fresh);
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const e = (data as ApiErrorBody | null)?.error;
    throw new ApiError(res.status, e?.code ?? "UNKNOWN", e?.message ?? res.statusText, e?.details);
  }
  return data as T;
}
