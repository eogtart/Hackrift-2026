import { DEFAULT_MODE, type Mode } from "@hackrift/shared";

/** A profile's mode. Profiles created before modes existed have none and count as the default (friends). */
export const modeOf = (p: { mode?: string | null } | null | undefined): Mode =>
  p?.mode === "dating" ? "dating" : p?.mode === "friends" ? "friends" : DEFAULT_MODE;

/** Mongo filter for "profiles in this mode", including legacy profiles without the field when the mode is the default. */
export const modeFilter = (mode: Mode) =>
  mode === DEFAULT_MODE ? { $in: [DEFAULT_MODE, null] } : mode;
