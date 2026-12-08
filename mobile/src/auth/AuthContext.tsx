import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { AuthResponse, LoginInput, PublicUser, RegisterInput } from "@hackrift/shared";
import { isApiError, onSessionExpired } from "../api/client";
import { accountApi, authApi } from "../api/endpoints";
import { runLogoutHooks } from "./logoutHooks";
import { clearTokens, loadTokens, saveTokens } from "./tokenStorage";

type Status = "loading" | "signedOut" | "signedIn" | "error";

interface AuthContextValue {
  status: Status;
  user: PublicUser | null;
  /** Set when startup could not reach the server (tokens are kept; retry works). */
  error: string | null;
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
  /** Deletes the account on the server, then signs out. Rejects (and stays signed in) if the server call fails. */
  deleteAccount: () => Promise<void>;
  retry: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [user, setUser] = useState<PublicUser | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  // A rejected refresh token (revoked / expired / reused) signs the user out everywhere in the app.
  useEffect(() => {
    onSessionExpired(() => {
      setUser(null);
      setStatus("signedOut");
    });
    return () => onSessionExpired(undefined);
  }, []);

  // Restore the session from secure storage on launch (the client refreshes the access token if needed).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setStatus("loading");
      try {
        if (!(await loadTokens())) return !cancelled && setStatus("signedOut");
        const { user: me } = await authApi.me();
        if (cancelled) return;
        setUser(me);
        setStatus("signedIn");
      } catch (e) {
        if (cancelled) return;
        if (isApiError(e) && e.status === 401) {
          await clearTokens();
          setStatus("signedOut");
        } else {
          setError(e instanceof Error ? e.message : "Cannot reach the server");
          setStatus("error");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const accept = useCallback(async (res: AuthResponse) => {
    await saveTokens(res.tokens);
    setUser(res.user);
    setError(null);
    setStatus("signedIn");
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      error,
      login: async (input) => accept(await authApi.login(input)),
      register: async (input) => accept(await authApi.register(input)),
      logout: async () => {
        await runLogoutHooks(); // e.g. unregister the push token while the session is still valid
        const tokens = await loadTokens();
        await clearTokens();
        setUser(null);
        setStatus("signedOut");
        if (tokens) await authApi.logout(tokens.refreshToken).catch(() => undefined); // best effort: revoke server-side
      },
      deleteAccount: async () => {
        await accountApi.delete(); // failure propagates: the account still exists, so do not pretend to sign out
        // The server already removed the push token and every refresh token, so there is nothing to unregister.
        await clearTokens();
        setUser(null);
        setStatus("signedOut");
      },
      retry: () => setAttempt((n) => n + 1),
    }),
    [status, user, error, accept],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
