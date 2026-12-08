import { act, create } from "react-test-renderer";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-native", () => ({
  View: "View",
  StyleSheet: { create: <T,>(s: T) => s },
}));
vi.mock("@expo/vector-icons", () => ({ Ionicons: "Ionicons" }));

import { DefaultAvatar, avatarIconFor } from "./DefaultAvatar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const render = (el: React.ReactElement) => {
  let r!: ReturnType<typeof create>;
  act(() => {
    r = create(el);
  });
  return r;
};
const iconOf = (el: React.ReactElement) =>
  render(el).root.findByType("Ionicons" as never).props.name as string;

describe("DefaultAvatar", () => {
  it("is a man for male, a woman for female and a neutral person for everyone else", () => {
    expect(avatarIconFor("male")).toBe("man");
    expect(avatarIconFor("female")).toBe("woman");
    for (const g of ["non_binary", "prefer_not_to_say", undefined, null, ""])
      expect(avatarIconFor(g)).toBe("person");
  });
  it("renders the silhouette for the gender it is given", () => {
    expect(iconOf(<DefaultAvatar gender="male" />)).toBe("man");
    expect(iconOf(<DefaultAvatar gender="female" size={160} />)).toBe("woman");
    expect(iconOf(<DefaultAvatar gender="non_binary" shape="fill" size={120} />)).toBe("person");
    expect(iconOf(<DefaultAvatar />)).toBe("person");
  });
  it("is a circle of the requested size by default", () => {
    const r = render(<DefaultAvatar gender="male" size={40} />);
    const style = r.root.findByProps({ testID: "default-avatar" }).props.style.flat();
    expect(style).toContainEqual({ width: 40, height: 40, borderRadius: 20 });
  });
});
