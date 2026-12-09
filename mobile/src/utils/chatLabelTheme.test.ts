import { describe, expect, it } from "vitest";
import { LABEL_PRESETS } from "@hackrift/shared";
import { LABEL_PRESET_STYLES, bubbleColorsFor, getChatLabelBadge } from "./chatLabelTheme";

const channel = (v: number) => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return (
    0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
  );
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

describe("getChatLabelBadge presets", () => {
  it.each([
    ["Friend", "🤝", "#1E90FF"],
    ["Dating", "❤️", "#FF4B6B"],
    ["Study Buddy", "📚", "#4CAF50"],
    ["Hangout", "🥳", "#9C27B0"],
  ])("%s has its emoji %s and colour %s", (label, emoji, color) => {
    const b = getChatLabelBadge(label, "friends");
    expect(b).toMatchObject({
      emoji,
      text: `${emoji} ${label}`,
      primary: color,
      borderColor: color,
      isPreset: true,
    });
  });

  it("the colour belongs to the label, not to the chat's mode", () => {
    expect(getChatLabelBadge("Study Buddy", "dating").primary).toBe("#4CAF50");
    expect(getChatLabelBadge("Dating", "friends").primary).toBe("#FF4B6B");
    expect(getChatLabelBadge("Friend", "dating").primary).toBe("#1E90FF");
  });

  it("matches case-insensitively after trimming, and shows the canonical name", () => {
    for (const raw of ["study buddy", "STUDY BUDDY", "  Study Buddy  ", "sTuDy bUdDy"]) {
      expect(getChatLabelBadge(raw, "friends")).toMatchObject({
        emoji: "📚",
        text: "📚 Study Buddy",
        primary: "#4CAF50",
      });
    }
    expect(getChatLabelBadge(" hangout\n", "dating").text).toBe("🥳 Hangout");
  });

  it("covers every preset the Edit Label sheet offers", () => {
    expect(LABEL_PRESET_STYLES.map((p) => p.name).sort()).toEqual([...LABEL_PRESETS].sort());
  });
});

describe("getChatLabelBadge custom labels", () => {
  it("shows the text as typed, no emoji, in the colour of the chat's mode", () => {
    expect(getChatLabelBadge("Gym Bro", "friends")).toMatchObject({
      emoji: null,
      text: "Gym Bro",
      primary: "#1E90FF",
      borderColor: "#1E90FF",
      isPreset: false,
    });
    expect(getChatLabelBadge("Gym Bro", "dating")).toMatchObject({
      emoji: null,
      text: "Gym Bro",
      primary: "#FF4B6B",
    });
  });
  it("trims the text, and does not treat near-misses as presets", () => {
    expect(getChatLabelBadge("  Gym Bro  ", "friends").text).toBe("Gym Bro");
    expect(getChatLabelBadge("Friends", "friends")).toMatchObject({ emoji: null, isPreset: false });
    expect(getChatLabelBadge("Study  Buddy", "friends").isPreset).toBe(false);
  });
  it("a missing or blank label reads as the mode's default preset", () => {
    expect(getChatLabelBadge(undefined, "friends").text).toBe("🤝 Friend");
    expect(getChatLabelBadge("   ", "dating").text).toBe("❤️ Dating");
    expect(getChatLabelBadge(null, "dating").primary).toBe("#FF4B6B");
  });
});

describe("getChatLabelBadge styling", () => {
  it("every badge is readable: text on its soft tint has at least 4.5:1 contrast", () => {
    const labels = [...LABEL_PRESETS, "Gym Bro"];
    for (const mode of ["friends", "dating"] as const) {
      for (const l of labels) {
        const b = getChatLabelBadge(l, mode);
        expect(contrast(b.textColor, b.backgroundColor), `${l}/${mode}`).toBeGreaterThanOrEqual(
          4.5,
        );
        expect(b.backgroundColor).toMatch(/^#[0-9A-F]{6}$/);
        expect(b.backgroundColor).not.toBe(b.textColor);
      }
    }
  });
  it("the tint is light and the text is a darker shade of the same colour", () => {
    const b = getChatLabelBadge("Hangout", "friends");
    expect(luminance(b.backgroundColor)).toBeGreaterThan(0.8);
    expect(luminance(b.textColor)).toBeLessThan(luminance(b.primary));
  });
  it("is deterministic", () => {
    expect(getChatLabelBadge("Hangout", "friends")).toEqual(
      getChatLabelBadge("Hangout", "friends"),
    );
  });
});

describe("bubbleColorsFor", () => {
  it("follows the label, not the chat's mode", () => {
    expect(bubbleColorsFor("Study Buddy", "dating").accent).toBe("#4CAF50");
    expect(bubbleColorsFor("Hangout", "friends").accent).toBe("#9C27B0");
    expect(bubbleColorsFor("Friend", "dating").accent).toBe("#1E90FF");
    expect(bubbleColorsFor("Dating", "friends").accent).toBe("#FF4B6B");
  });
  it("a custom, blank or missing label uses the mode colour", () => {
    expect(bubbleColorsFor("Gym Bro", "dating").accent).toBe("#FF4B6B");
    expect(bubbleColorsFor("Gym Bro", "friends").accent).toBe("#1E90FF");
    expect(bubbleColorsFor(null, "friends").accent).toBe("#1E90FF");
    expect(bubbleColorsFor("  ", "dating").accent).toBe("#FF4B6B");
  });
  it("matches presets case-insensitively", () => {
    expect(bubbleColorsFor(" study buddy ", "friends").accent).toBe("#4CAF50");
  });
  it("white text on every bubble has at least 4.5:1 contrast", () => {
    for (const l of [...LABEL_PRESETS, "Gym Bro"]) {
      for (const mode of ["friends", "dating"] as const) {
        const c = bubbleColorsFor(l, mode);
        expect(contrast(c.onBubble, c.bubble), `${l}/${mode}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
  it("stays the same hue family: the bubble is the accent darkened, never lighter", () => {
    const c = bubbleColorsFor("Study Buddy", "friends");
    expect(c.bubble).not.toBe(c.accent);
    expect(luminance(c.bubble)).toBeLessThan(luminance(c.accent));
    expect(c.bubble).toMatch(/^#[0-9A-F]{6}$/);
  });
  it("exposes only sent-bubble colours: no background tint to wash the screen with", () => {
    expect(Object.keys(bubbleColorsFor("Hangout", "friends")).sort()).toEqual([
      "accent",
      "bubble",
      "onBubble",
    ]);
  });
});
