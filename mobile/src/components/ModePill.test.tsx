import { act, create } from "react-test-renderer";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MODE_THEMES } from "../mode/modeTheme";

const h = vi.hoisted(() => ({
  toggleMode: vi.fn(),
  state: { isSwitchingMode: false, mode: "friends" as "friends" | "dating" },
}));

vi.mock("react-native", () => ({
  Pressable: "Pressable",
  Text: "Text",
  StyleSheet: { create: <T,>(s: T) => s },
}));
vi.mock("@expo/vector-icons", () => ({ Ionicons: "Ionicons" }));
vi.mock("../profile/ProfileContext", () => ({
  useProfile: () => ({ toggleMode: h.toggleMode, isSwitchingMode: h.state.isSwitchingMode }),
}));
vi.mock("../mode/themeContext", () => ({ useTheme: () => MODE_THEMES[h.state.mode] }));

import { ModePill } from "./ModePill";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const render = () => {
  let r!: ReturnType<typeof create>;
  act(() => {
    r = create(<ModePill />);
  });
  return r;
};
const button = (r: ReturnType<typeof create>) => r.root.findByProps({ testID: "mode-pill-button" });
// Pressable's style is a function of { pressed }; flatten it like React Native does.
const styleOf = (r: ReturnType<typeof create>, pressed = false) =>
  Object.assign({}, ...[button(r).props.style({ pressed })].flat(Infinity).filter(Boolean));

beforeEach(() => {
  h.toggleMode.mockReset();
  h.state.isSwitchingMode = false;
  h.state.mode = "friends";
});

describe("ModePill", () => {
  it("is an accessible button with a swap icon next to the mode name", () => {
    const r = render();
    const b = button(r);
    expect(b.props).toMatchObject({
      accessibilityRole: "button",
      accessibilityLabel: "Switch mode",
      disabled: false,
    });
    expect(r.root.findByType("Ionicons" as never).props.name).toBe("swap-horizontal");
    expect(JSON.stringify(r.toJSON())).toContain("🤝 Friends Mode");
  });

  it("tapping it calls toggleMode()", () => {
    const r = render();
    act(() => button(r).props.onPress());
    expect(h.toggleMode).toHaveBeenCalledTimes(1);
  });

  it("is blue in Friends Mode and pink in Dating Mode (label, border and icon follow the theme)", () => {
    const friends = render();
    expect(styleOf(friends).borderColor).toBe("#1E90FF");
    expect(friends.root.findByType("Ionicons" as never).props.color).toBe("#1E90FF");
    h.state.mode = "dating";
    const dating = render();
    expect(styleOf(dating).borderColor).toBe("#FF4B6B");
    expect(dating.root.findByType("Ionicons" as never).props.color).toBe("#FF4B6B");
    expect(JSON.stringify(dating.toJSON())).toContain("❤️ Dating Mode");
  });

  it("while a switch is running it is disabled and dimmed; pressing dims it a little too", () => {
    const idle = render();
    expect(styleOf(idle).opacity).toBeUndefined();
    expect(styleOf(idle, true).opacity).toBeLessThan(1);
    h.state.isSwitchingMode = true;
    const busy = render();
    expect(button(busy).props.disabled).toBe(true);
    expect(button(busy).props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    expect(styleOf(busy).opacity).toBeLessThan(1);
  });
});
