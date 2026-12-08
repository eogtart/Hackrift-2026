import { createContext, useContext } from "react";
import type { Mode } from "@hackrift/shared";
import { MODE_THEMES, type ModeTheme } from "./modeTheme";

/** Defaults to friends, so screens shown outside the provider (sign-in) and tests have a theme too. */
export const ThemeContext = createContext<ModeTheme>(MODE_THEMES.friends);

export const useTheme = (): ModeTheme => useContext(ThemeContext);

export interface ThemePreview {
  /** A mode shown before it is saved (first-time setup), or null when the saved mode applies. */
  previewMode: Mode | null;
  /** Previews a mode app-wide: tab bar, buttons, chips. Pass null to go back to the saved mode. */
  setPreviewMode: (mode: Mode | null) => void;
}

/** Default (outside ThemeProvider, tests): nothing to preview and setting it does nothing. */
export const ThemePreviewContext = createContext<ThemePreview>({
  previewMode: null,
  setPreviewMode: () => undefined,
});

export const useThemePreview = (): ThemePreview => useContext(ThemePreviewContext);
