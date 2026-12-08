import { act, create } from "react-test-renderer";
import { describe, expect, it, vi } from "vitest";
import { MODE_THEMES } from "../mode/modeTheme";

vi.mock("react-native", () => ({
  Pressable: "Pressable",
  View: "View",
  StyleSheet: { create: <T,>(s: T) => s },
}));
vi.mock("@expo/vector-icons", () => ({ Ionicons: "Ionicons" }));
vi.mock("../mode/themeContext", () => ({ useTheme: () => MODE_THEMES.dating }));

import { FiltersButton } from "./FiltersButton";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const render = (active: boolean, onPress = vi.fn()) => {
  let r!: ReturnType<typeof create>;
  act(() => {
    r = create(<FiltersButton active={active} onPress={onPress} />);
  });
  return { r, onPress };
};

describe("FiltersButton", () => {
  it("is an accessible icon button that opens the filters", () => {
    const { r, onPress } = render(false);
    const b = r.root.findByProps({ testID: "filters-button" });
    expect(b.props).toMatchObject({ accessibilityRole: "button", accessibilityLabel: "Filters" });
    expect(r.root.findByType("Ionicons" as never).props.name).toBe("options-outline");
    act(() => b.props.onPress());
    expect(onPress).toHaveBeenCalledTimes(1);
  });
  it("shows the indicator dot only while a filter is active", () => {
    expect(render(false).r.root.findAllByProps({ testID: "filters-active-dot" })).toHaveLength(0);
    const on = render(true).r.root.findAllByProps({ testID: "filters-active-dot" });
    expect(on.length).toBeGreaterThan(0);
  });
});
