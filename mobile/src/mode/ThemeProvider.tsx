import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "../auth/AuthContext";
import { useProfile } from "../profile/ProfileContext";
import { loadCachedMode, saveCachedMode } from "./modeCache";
import { resolveMode, themeFor } from "./modeTheme";
import { ThemeContext } from "./themeContext";
import type { Mode } from "@hackrift/shared";

/**
 * The app-wide theme, derived from the signed-in user's profile mode. The last known mode is cached per user, and the
 * children are held back for the few milliseconds it takes to read it, so the first frame is already in the right
 * colours instead of flashing the default. Mount inside AuthProvider and ProfileProvider.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { profile } = useProfile();
  const userId = user?.id;
  const [cache, setCache] = useState<{ ready: boolean; mode: Mode | null }>({
    ready: false,
    mode: null,
  });

  useEffect(() => {
    let stale = false;
    setCache({ ready: false, mode: null });
    if (!userId) {
      setCache({ ready: true, mode: null });
      return;
    }
    void loadCachedMode(userId).then((mode) => {
      if (!stale) setCache({ ready: true, mode });
    });
    return () => {
      stale = true;
    };
  }, [userId]);

  const profileMode = profile?.mode;
  useEffect(() => {
    if (userId && profileMode) void saveCachedMode(userId, profileMode);
  }, [userId, profileMode]);

  const mode = resolveMode(profileMode, cache.mode);
  const theme = useMemo(() => themeFor(mode), [mode]);
  if (!cache.ready) return null;
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}
