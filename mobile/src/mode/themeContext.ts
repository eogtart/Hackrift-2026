import { createContext, useContext } from "react";
import { MODE_THEMES, type ModeTheme } from "./modeTheme";

/** Defaults to friends, so screens shown outside the provider (sign-in) and tests have a theme too. */
export const ThemeContext = createContext<ModeTheme>(MODE_THEMES.friends);

export const useTheme = (): ModeTheme => useContext(ThemeContext);
