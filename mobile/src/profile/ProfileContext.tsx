import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { ProfileDto } from "@hackrift/shared";
import { isApiError } from "../api/client";
import { profileApi } from "../api/endpoints";

type Status = "loading" | "ready" | "error";

interface ProfileContextValue {
  /** null while loading, or when the user has not created a profile yet (status "ready"). */
  profile: ProfileDto | null;
  status: Status;
  error: string | null;
  refresh: () => Promise<void>;
  /** Publish a profile the server just returned (after create / edit) so every screen updates without a reload. */
  setProfile: (p: ProfileDto) => void;
}
const ProfileContext = createContext<ProfileContextValue | null>(null);

/**
 * The signed-in user's own profile, shared by the Profile preview, the editor and Settings. Mounted only while signed
 * in, so logging out unmounts it and the next person to log in starts empty instead of seeing the previous profile.
 */
export function ProfileProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{
    profile: ProfileDto | null;
    status: Status;
    error: string | null;
  }>({
    profile: null,
    status: "loading",
    error: null,
  });

  const refresh = useCallback(async () => {
    try {
      const profile = await profileApi.get();
      setState({ profile, status: "ready", error: null });
    } catch (e) {
      const error = isApiError(e) ? e.message : "Could not load your profile.";
      setState((s) => ({ ...s, status: "error", error }));
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const setProfile = useCallback(
    (profile: ProfileDto) => setState({ profile, status: "ready", error: null }),
    [],
  );
  const value = useMemo(() => ({ ...state, refresh, setProfile }), [state, refresh, setProfile]);
  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile(): ProfileContextValue {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error("useProfile must be used inside <ProfileProvider>");
  return ctx;
}
