import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "../auth/AuthContext";
import { useProfile } from "../profile/ProfileContext";
import { loadCachedMode, saveCachedMode } from "./modeCache";
import { resolveMode, themeFor } from "./modeTheme";
import { ThemeContext, ThemePreviewContext, type ThemePreview } from "./themeContext";
import type { Mode } from "@hackrift/shared";

/**
 * The app-wide theme, derived from the signed-in user's profile mode. The last known mode is cached per user, and the
 * children are held back for the few milliseconds it takes to read it, so the first frame is already in the right
 * colours instead of flashing the default. A preview mode (first-time setup) overrides the saved mode until it is cleared:
 * on logout, when the profile's mode changes (it was saved), or by the screen that set it. Mount inside AuthProvider and
 * ProfileProvider.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { profile } = useProfile();
  const userId = user?.id;
  const [previewMode, setPreviewMode] = useState<Mode | null>(null);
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

  // A preview never outlives its user or a saved profile: clear it on logout / account switch and when the mode saved
  // on the profile changes (including the profile appearing after the first save).
  useEffect(() => {
    setPreviewMode(null);
  }, [userId, profileMode]);

  const mode = previewMode ?? resolveMode(profileMode, cache.mode);
  const theme = useMemo(() => themeFor(mode), [mode]);
  const preview = useMemo<ThemePreview>(() => ({ previewMode, setPreviewMode }), [previewMode]);
  if (!cache.ready) return null;
  return (
    <ThemePreviewContext.Provider value={preview}>
      <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>
    </ThemePreviewContext.Provider>
  );
}
