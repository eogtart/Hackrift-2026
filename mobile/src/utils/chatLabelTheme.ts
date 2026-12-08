import type { Mode } from "@hackrift/shared";
import { themeFor } from "../mode/modeTheme";

export interface ChatLabelBadge {
  /** Preset emoji, or null for a custom label (the user's text is shown as typed, with nothing prefixed). */
  emoji: string | null;
  /** What to draw in the pill: "📚 Study Buddy", or just "Gym Bro". */
  text: string;
  /** The label's accent colour: the preset's own, or the match mode's for a custom label. */
  primary: string;
  /** Soft tint of the accent. */
  backgroundColor: string;
  /** The accent darkened until it is easy to read on the tint (WCAG AA, 4.5:1 or better). */
  textColor: string;
  /** The accent itself. */
  borderColor: string;
  /** True when the label is one of the four presets. */
  isPreset: boolean;
}

interface Preset {
  name: string;
  emoji: string;
  primary: string;
}

/** The four quick labels. Their colours are fixed, whatever mode the chat is in. */
export const LABEL_PRESET_STYLES: readonly Preset[] = [
  { name: "Friend", emoji: "🤝", primary: "#1E90FF" },
  { name: "Dating", emoji: "❤️", primary: "#FF4B6B" },
  { name: "Study Buddy", emoji: "📚", primary: "#4CAF50" },
  { name: "Hangout", emoji: "🥳", primary: "#9C27B0" },
];

const byName = new Map(LABEL_PRESET_STYLES.map((p) => [p.name.toLowerCase(), p]));

const hexToRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = (rgb: number[]) =>
  `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
/** `amount` of `to` mixed into `hex` (0 = unchanged, 1 = `to`). */
const mix = (hex: string, to: [number, number, number], amount: number) =>
  toHex(hexToRgb(hex).map((v, i) => v + (to[i]! - v) * amount));

export const tintOf = (primary: string) => mix(primary, [255, 255, 255], 0.9);
export const darkenForText = (primary: string) => mix(primary, [0, 0, 0], 0.45);

/**
 * How a chat's label looks, the same in the chat list, the chat header and the Edit Label sheet. Presets match
 * case-insensitively after trimming ("  study buddy " is Study Buddy) and show their emoji and colour; any other text
 * is shown as typed in the colour of the chat's mode. Pure: no React, no theme context. (The chat bubbles are NOT
 * coloured by this: they follow the match's mode only.)
 */
export function getChatLabelBadge(
  label: string | null | undefined,
  matchMode: Mode,
): ChatLabelBadge {
  const trimmed = (label ?? "").trim();
  // An empty label reads as the mode's default preset (older chats).
  const preset = byName.get(
    (trimmed || (matchMode === "dating" ? "Dating" : "Friend")).toLowerCase(),
  );
  const primary = preset?.primary ?? themeFor(matchMode).primary;
  return {
    emoji: preset?.emoji ?? null,
    text: preset ? `${preset.emoji} ${preset.name}` : trimmed,
    primary,
    backgroundColor: tintOf(primary),
    textColor: darkenForText(primary),
    borderColor: primary,
    isPreset: !!preset,
  };
}
