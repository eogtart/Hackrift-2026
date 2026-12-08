import { act, create } from "react-test-renderer";
import type { AuthResponse, ProfileDto } from "@hackrift/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Real: AuthProvider, SocketProvider, ProfileProvider, token storage/cache and the logout hooks.
// Mocked: the network, the OS keystore and socket.io.
const h = vi.hoisted(() => {
  const store = new Map<string, string>();
  return {
    store,
    secure: {
      setItemAsync: vi.fn(async (k: string, v: string) => void store.set(k, v)),
      getItemAsync: vi.fn(async (k: string) => store.get(k) ?? null),
      deleteItemAsync: vi.fn(async (k: string) => void store.delete(k)),
    },
    login: vi.fn(),
    register: vi.fn(),
    serverLogout: vi.fn(),
    me: vi.fn(),
    deleteAccount: vi.fn(),
    pushClear: vi.fn(),
    profileGet: vi.fn(),
    sockets: [] as {
      connected: boolean;
      connect: ReturnType<typeof vi.fn>;
      disconnect: ReturnType<typeof vi.fn>;
      removeAllListeners: ReturnType<typeof vi.fn>;
      on: ReturnType<typeof vi.fn>;
    }[],
  };
});
vi.mock("expo-secure-store", () => h.secure);
vi.mock("../config", () => ({ SOCKET_URL: "http://test" }));
vi.mock("../api/client", () => ({ isApiError: () => false, onSessionExpired: vi.fn() }));
vi.mock("../api/endpoints", () => ({
  authApi: { login: h.login, register: h.register, logout: h.serverLogout, me: h.me },
  accountApi: { delete: h.deleteAccount },
  pushApi: { clear: h.pushClear },
  profileApi: { get: h.profileGet },
}));
vi.mock("socket.io-client", () => ({
  io: vi.fn(() => {
    const s = {
      connected: false,
      connect: vi.fn(),
      disconnect: vi.fn(),
      removeAllListeners: vi.fn(),
      on: vi.fn(),
    };
    h.sockets.push(s);
    return s;
  }),
}));

import { ProfileProvider, useProfile } from "../profile/ProfileContext";
import { SocketProvider } from "../socket/SocketContext";
import { AuthProvider, useAuth } from "./AuthContext";
import { registerLogoutHook } from "./logoutHooks";
import { setCachedTokens } from "./tokenCache";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TOKEN_KEY = "hackrift.tokens";
const session = (id: string): AuthResponse =>
  ({
    user: { id, email: `${id}@test.com`, emailVerified: true },
    tokens: { accessToken: `access-${id}`, refreshToken: `refresh-${id}` },
  }) as unknown as AuthResponse;
const profile = (name: string): ProfileDto =>
  ({
    userId: "x",
    displayName: name,
    university: "NUS",
    photos: ["https://x/a.jpg"],
  }) as unknown as ProfileDto;

let auth: ReturnType<typeof useAuth>;
let prof: ReturnType<typeof useProfile> | null;
const AuthSpy = () => {
  auth = useAuth();
  return null;
};
const ProfileSpy = () => {
  prof = useProfile();
  return null;
};
/** Mirrors App.tsx: the signed-in providers exist only while signed in. */
const SignedInTree = () => {
  const { status } = useAuth();
  return status === "signedIn" ? (
    <ProfileProvider>
      <SocketProvider>
        <ProfileSpy />
      </SocketProvider>
    </ProfileProvider>
  ) : null;
};

const mounted: ReturnType<typeof create>[] = [];
async function mountApp() {
  let r!: ReturnType<typeof create>;
  await act(async () => {
    r = create(
      <AuthProvider>
        <AuthSpy />
        <SignedInTree />
      </AuthProvider>,
    );
  });
  mounted.push(r);
  expect(auth.status).toBe("signedOut");
  return r;
}
async function signIn(id = "u1") {
  h.login.mockResolvedValueOnce(session(id));
  await act(async () => {
    await auth.login({ email: `${id}@test.com`, password: "pw" } as never);
  });
  expect(auth.status).toBe("signedIn");
}

const cleanups: (() => void)[] = [];
beforeEach(() => {
  h.store.clear();
  h.sockets.length = 0;
  setCachedTokens(null);
  for (const m of [h.secure.setItemAsync, h.secure.getItemAsync, h.secure.deleteItemAsync])
    m.mockClear();
  for (const m of [
    h.login,
    h.register,
    h.serverLogout,
    h.me,
    h.deleteAccount,
    h.pushClear,
    h.profileGet,
  ])
    m.mockReset();
  h.serverLogout.mockResolvedValue(undefined);
  h.deleteAccount.mockResolvedValue(undefined);
  h.pushClear.mockResolvedValue(undefined);
  h.profileGet.mockResolvedValue(profile("Ann"));
  prof = null;
});
afterEach(async () => {
  vi.useRealTimers();
  while (cleanups.length) cleanups.pop()!();
  while (mounted.length) await act(async () => mounted.pop()!.unmount());
});

/** Everything a signed-out device must look like. */
function expectWiped() {
  expect(auth.status).toBe("signedOut");
  expect(auth.user).toBeNull();
  expect(h.store.has(TOKEN_KEY)).toBe(false);
  expect(h.secure.deleteItemAsync).toHaveBeenCalledWith(TOKEN_KEY);
  expect(h.sockets).toHaveLength(1);
  expect(h.sockets[0]!.disconnect).toHaveBeenCalled();
  expect(h.sockets[0]!.removeAllListeners).toHaveBeenCalled();
}

describe("logout()", () => {
  it("unregisters the push token while still signed in, disconnects the socket, wipes tokens and state", async () => {
    await mountApp();
    await signIn();
    expect(h.store.has(TOKEN_KEY)).toBe(true);
    expect(h.sockets).toHaveLength(1);
    let tokenPresentDuringPushClear = false;
    h.pushClear.mockImplementation(async () => {
      tokenPresentDuringPushClear = h.store.has(TOKEN_KEY); // the DELETE needs the session
    });
    cleanups.push(registerLogoutHook(() => h.pushClear("ExponentPushToken[x]")));

    await act(async () => auth.logout());

    expect(h.pushClear).toHaveBeenCalledTimes(1);
    expect(tokenPresentDuringPushClear).toBe(true);
    expect(h.serverLogout).toHaveBeenCalledWith("refresh-u1"); // refresh token revoked server-side
    expectWiped();
  });

  it("still signs out completely when the push-token DELETE and the server logout both fail (offline)", async () => {
    await mountApp();
    await signIn();
    h.pushClear.mockRejectedValue(new Error("Network request failed"));
    h.serverLogout.mockRejectedValue(new Error("Network request failed"));
    cleanups.push(registerLogoutHook(() => h.pushClear("ExponentPushToken[x]")));

    await act(async () => {
      await expect(auth.logout()).resolves.toBeUndefined(); // never throws
    });

    expect(h.pushClear).toHaveBeenCalledTimes(1);
    expect(h.serverLogout).toHaveBeenCalledTimes(1);
    expectWiped();
  });

  it("does not hang when the push-token DELETE never answers (offline requests can stall)", async () => {
    await mountApp();
    await signIn();
    h.pushClear.mockReturnValue(new Promise(() => undefined)); // never settles
    cleanups.push(registerLogoutHook(() => h.pushClear("ExponentPushToken[x]")));

    vi.useFakeTimers();
    let done = false;
    await act(async () => {
      const p = auth.logout().then(() => (done = true));
      await vi.advanceTimersByTimeAsync(500);
      expect(done).toBe(false); // still waiting for the hook, but only up to the cap
      await vi.advanceTimersByTimeAsync(3000);
      await p;
    });

    expect(done).toBe(true);
    expectWiped();
  });

  it("resets the profile state: the next person to sign in does not see the previous profile", async () => {
    await mountApp();
    await signIn("u1");
    await act(async () => {});
    expect(prof?.profile?.displayName).toBe("Ann");

    await act(async () => auth.logout());
    expect(auth.status).toBe("signedOut");

    h.profileGet.mockReturnValue(new Promise(() => undefined)); // the next account's profile is still loading
    await signIn("u2");
    expect(prof?.profile).toBeNull();
    expect(prof?.status).toBe("loading");
  });
});

describe("deleteAccount()", () => {
  it("calls DELETE /me, disconnects the socket, wipes tokens and state, without needing the push endpoint", async () => {
    await mountApp();
    await signIn();
    cleanups.push(registerLogoutHook(() => h.pushClear("ExponentPushToken[x]")));

    await act(async () => auth.deleteAccount());

    expect(h.deleteAccount).toHaveBeenCalledTimes(1);
    expect(h.pushClear).not.toHaveBeenCalled(); // the server clears the token as part of the deletion
    expect(h.serverLogout).not.toHaveBeenCalled(); // all sessions are already revoked by the deletion
    expectWiped();
  });

  it("works with the push endpoint offline (it is never called)", async () => {
    await mountApp();
    await signIn();
    h.pushClear.mockRejectedValue(new Error("Network request failed"));
    cleanups.push(registerLogoutHook(() => h.pushClear("ExponentPushToken[x]")));
    await act(async () => auth.deleteAccount());
    expectWiped();
  });

  it("when the server call fails the account still exists: stay signed in, keep tokens and the socket", async () => {
    await mountApp();
    await signIn();
    h.deleteAccount.mockRejectedValue(new Error("Network request failed"));

    await act(async () => {
      await expect(auth.deleteAccount()).rejects.toThrow("Network request failed");
    });

    expect(auth.status).toBe("signedIn");
    expect(auth.user?.id).toBe("u1");
    expect(h.store.has(TOKEN_KEY)).toBe(true);
    expect(h.sockets[0]!.disconnect).not.toHaveBeenCalled();
    // and a retry works
    h.deleteAccount.mockResolvedValue(undefined);
    await act(async () => auth.deleteAccount());
    expectWiped();
  });

  it("resets the profile state too", async () => {
    await mountApp();
    await signIn("u1");
    await act(async () => {});
    expect(prof?.profile).not.toBeNull();
    await act(async () => auth.deleteAccount());
    h.profileGet.mockReturnValue(new Promise(() => undefined));
    await signIn("u2");
    expect(prof?.profile).toBeNull();
  });
});
