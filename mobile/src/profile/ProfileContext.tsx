import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Mode, ProfileDto } from "@hackrift/shared";
import { isApiError } from "../api/client";
import { profileApi } from "../api/endpoints";
import { createModeToggle, type SwitchResult } from "../mode/modeSwitch";
import { themeFor } from "../mode/modeTheme";

type Status = "loading" | "ready" | "error";

interface ProfileContextValue {
  /** null while loading, or when the user has not created a profile yet (status "ready"). */
  profile: ProfileDto | null;
  status: Status;
  error: string | null;
  refresh: () => Promise<void>;
  /** Publish a profile the server just returned (after create / edit) so every screen updates without a reload. */
  setProfile: (p: ProfileDto) => void;
  /**
   * Switches Friends <-> Dating (the mode pill and Settings both call this). The new mode and theme show at once; if
   * the request fails the old mode is restored and an alert says so. Ignored (returns null) while a switch is running
   * or when there is no profile yet.
   */
  toggleMode: () => Promise<SwitchResult | null>;
  /** True while a switch is in flight: disable the controls that start one. */
  isSwitchingMode: boolean;
  /** Counts finished switch attempts (success or failure): screens refetch mode-dependent data when it changes. */
  modeSettledCount: number;
}
const ProfileContext = createContext<ProfileContextValue | null>(null);

/**
 * The signed-in user's own profile, shared by the Profile preview, the editor and Settings. Mounted only while signed
 * in, so logging out unmounts it and the next person to log in starts empty instead of seeing the previous profile.
 */
export function ProfileProvider({
  children,
  onModeSwitchFailed,
}: {
  children: ReactNode;
  /** Tells the user a mode switch failed and was undone (the app shows an alert; this file stays free of react-native). */
  onModeSwitchFailed?: (title: string, message: string) => void;
}) {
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
  const [isSwitchingMode, setIsSwitchingMode] = useState(false);
  const [modeSettledCount, setModeSettledCount] = useState(0);
  const modeRef = useRef<Mode | null>(null);
  modeRef.current = state.profile?.mode ?? null;
  const toggleMode = useMemo(
    () =>
      createModeToggle({
        getMode: () => modeRef.current,
        update: profileApi.update,
        setModeLocally: (mode) =>
          setState((s) => (s.profile ? { ...s, profile: { ...s.profile, mode } } : s)),
        publish: setProfile,
        onFail: (error, stillIn) =>
          onModeSwitchFailed?.(
            "Could not switch mode",
            `${isApiError(error) ? error.message : "Check your connection and try again."} You are still in ${themeFor(stillIn).label}.`,
          ),
        onBusy: setIsSwitchingMode,
        onSettled: () => setModeSettledCount((n) => n + 1),
      }),
    [setProfile, onModeSwitchFailed],
  );
  const value = useMemo(
    () => ({ ...state, refresh, setProfile, toggleMode, isSwitchingMode, modeSettledCount }),
    [state, refresh, setProfile, toggleMode, isSwitchingMode, modeSettledCount],
  );
  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile(): ProfileContextValue {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error("useProfile must be used inside <ProfileProvider>");
  return ctx;
}
