import { act, create } from "react-test-renderer";
import type { Mode } from "@hackrift/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  user: { id: "u1" } as { id: string } | null,
  profile: null as { mode: Mode } | null,
  load: vi.fn(),
  save: vi.fn(),
}));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => ({ user: h.user }) }));
vi.mock("../profile/ProfileContext", () => ({ useProfile: () => ({ profile: h.profile }) }));
vi.mock("./modeCache", () => ({ loadCachedMode: h.load, saveCachedMode: h.save }));

import { ThemeProvider } from "./ThemeProvider";
import { tabBarColorsFor } from "./modeTheme";
import { useTheme, useThemePreview } from "./themeContext";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let seen: string[] = [];
let tabTint: string[] = [];
let preview!: ReturnType<typeof useThemePreview>;
const Probe = () => {
  const theme = useTheme();
  seen.push(theme.mode);
  // exactly what the bottom tab navigator reads
  tabTint.push(tabBarColorsFor({ primary: theme.primary, tint: theme.tint }).tabBarActiveTintColor);
  preview = useThemePreview();
  return null;
};
const tree = () => (
  <ThemeProvider>
    <Probe />
  </ThemeProvider>
);

const mounted: ReturnType<typeof create>[] = [];
async function mount() {
  let r!: ReturnType<typeof create>;
  await act(async () => {
    r = create(tree());
  });
  mounted.push(r);
  return r;
}

beforeEach(() => {
  seen = [];
  tabTint = [];
  h.user = { id: "u1" };
  h.profile = null;
  h.load.mockReset();
  h.save.mockReset();
  h.load.mockResolvedValue(null);
});
afterEach(async () => {
  while (mounted.length) await act(async () => mounted.pop()!.unmount());
});

describe("ThemeProvider", () => {
  it("is friends with nothing cached and no profile", async () => {
    await mount();
    expect(seen.at(-1)).toBe("friends");
  });

  it("renders nothing until the cached mode has been read, so the first frame is already the right colour", async () => {
    let release!: (m: Mode | null) => void;
    h.load.mockReturnValue(new Promise((r) => (release = r)));
    let r!: ReturnType<typeof create>;
    await act(async () => {
      r = create(tree());
    });
    mounted.push(r);
    expect(seen).toEqual([]); // held back
    await act(async () => release("dating"));
    expect(seen).toEqual(["dating"]); // and never rendered as "friends" first
  });

  it("uses the cached mode until the profile loads, then the profile wins", async () => {
    h.load.mockResolvedValue("dating");
    const r = await mount();
    expect(seen.at(-1)).toBe("dating");
    h.profile = { mode: "friends" };
    await act(async () => r.update(tree()));
    expect(seen.at(-1)).toBe("friends");
  });

  it("follows a mode switch immediately and remembers it for the next launch", async () => {
    h.profile = { mode: "friends" };
    const r = await mount();
    expect(h.save).toHaveBeenLastCalledWith("u1", "friends");
    h.profile = { mode: "dating" };
    await act(async () => r.update(tree()));
    expect(seen.at(-1)).toBe("dating");
    expect(h.save).toHaveBeenLastCalledWith("u1", "dating");
  });

  it("does not cache anything for a signed-out user or before a profile exists", async () => {
    h.user = null;
    await mount();
    expect(h.load).not.toHaveBeenCalled();
    expect(h.save).not.toHaveBeenCalled();
    h.user = { id: "u2" };
    await mount();
    expect(h.save).not.toHaveBeenCalled(); // no profile yet
  });

  it("reads the cache for the signed-in user", async () => {
    h.user = { id: "u7" };
    await mount();
    expect(h.load).toHaveBeenCalledWith("u7");
  });

  describe("preview mode (first-time setup)", () => {
    it("overrides the saved mode app-wide at once, and the tab bar tint follows: blue -> pink -> blue", async () => {
      await mount();
      expect(tabTint.at(-1)).toBe("#1E90FF");
      await act(async () => preview.setPreviewMode("dating"));
      expect(seen.at(-1)).toBe("dating");
      expect(tabTint.at(-1)).toBe("#FF4B6B");
      expect(preview.previewMode).toBe("dating");
      await act(async () => preview.setPreviewMode("friends"));
      expect(tabTint.at(-1)).toBe("#1E90FF");
    });

    it("wins over a cached or saved mode, and null hands control back", async () => {
      h.load.mockResolvedValue("dating");
      await mount();
      expect(seen.at(-1)).toBe("dating");
      await act(async () => preview.setPreviewMode("friends"));
      expect(seen.at(-1)).toBe("friends");
      await act(async () => preview.setPreviewMode(null));
      expect(seen.at(-1)).toBe("dating");
    });

    it("is cleared when the profile is saved (its mode now applies)", async () => {
      const r = await mount();
      await act(async () => preview.setPreviewMode("dating"));
      h.profile = { mode: "friends" }; // saved as friends after the user flipped back and forth
      await act(async () => r.update(tree()));
      expect(preview.previewMode).toBeNull();
      expect(seen.at(-1)).toBe("friends");
    });

    it("is cleared on logout and never leaks to the next account", async () => {
      const r = await mount();
      await act(async () => preview.setPreviewMode("dating"));
      h.user = null;
      await act(async () => r.update(tree()));
      expect(preview.previewMode).toBeNull();
      h.user = { id: "u2" };
      await act(async () => r.update(tree()));
      expect(seen.at(-1)).toBe("friends");
    });

    it("is never written to the mode cache (only a saved profile mode is)", async () => {
      await mount();
      await act(async () => preview.setPreviewMode("dating"));
      expect(h.save).not.toHaveBeenCalled();
    });

    it("does nothing outside a provider (the default context)", async () => {
      let outside!: ReturnType<typeof useThemePreview>;
      const Outside = () => {
        outside = useThemePreview();
        return null;
      };
      let r!: ReturnType<typeof create>;
      await act(async () => {
        r = create(<Outside />);
      });
      mounted.push(r);
      expect(outside.previewMode).toBeNull();
      expect(() => outside.setPreviewMode("dating")).not.toThrow();
    });
  });
});
