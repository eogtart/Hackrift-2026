import { createElement } from "react";
import { act, create, type ReactTestInstance } from "react-test-renderer";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_PHOTOS } from "@hackrift/shared";

// react-native cannot load in Node: replace its primitives with host strings so the real component logic renders.
vi.mock("react-native", () => ({
  Image: "Image",
  Pressable: "Pressable",
  Text: "Text",
  TextInput: "TextInput",
  View: "View",
  StyleSheet: { create: <T,>(s: T) => s, absoluteFillObject: {}, hairlineWidth: 1 },
}));
vi.mock("./ui", () => ({
  // Same contract as the real Button: a disabled button ignores presses.
  Button: (p: { title: string; onPress: () => void; disabled?: boolean }) =>
    createElement("button-mock", {
      title: p.title,
      disabled: !!p.disabled,
      onPress: p.disabled ? undefined : p.onPress,
    }),
}));

import { PhotoListEditor } from "./PhotoListEditor";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "https://cdn.example.com/a";
let photos: string[];
let renderer: ReturnType<typeof create>;
const onChange = vi.fn((next: string[]) => {
  photos = next;
  act(() => renderer.update(<PhotoListEditor photos={photos} onChange={onChange} minPhotos={1} />));
});
const mount = (initial: string[], minPhotos = 1) => {
  photos = initial;
  act(() => {
    renderer = create(
      <PhotoListEditor photos={photos} onChange={onChange} minPhotos={minPhotos} />,
    );
  });
};
const root = () => renderer.root;
const byTitle = (t: string): ReactTestInstance =>
  root().find((n) => (n.type as unknown) === "button-mock" && n.props.title === t);
const input = () => root().findByProps({ testID: "photo-url-input" });
const type = (text: string) => act(() => input().props.onChangeText(text));
const press = (t: string) => act(() => byTitle(t).props.onPress?.());
const texts = () =>
  root()
    .findAll((n) => (n.type as unknown) === "Text")
    .map((n) => n.children.join(""));
const tiles = () => root().findAll((n) => n.props.testID === "photo-tile");

beforeEach(() => {
  onChange.mockClear();
});

describe("PhotoListEditor", () => {
  it("keeps the random button and adds the URL row with the specified input props", () => {
    mount([A]);
    expect(byTitle("Add random photo")).toBeTruthy();
    expect(byTitle("Add Photo")).toBeTruthy();
    expect(input().props).toMatchObject({
      placeholder: "Paste an image URL (e.g., https://...)",
      autoCapitalize: "none",
      autoCorrect: false,
      keyboardType: "url",
    });
    expect(texts()).toContain(`Photos (1/${MAX_PHOTOS})`);
  });

  it("adds a valid https URL: trimmed, rendered in the grid at once, input cleared", () => {
    mount([A]);
    type("   https://images.example.org/p?id=7&w=400   ");
    press("Add Photo");
    expect(onChange).toHaveBeenCalledWith([A, "https://images.example.org/p?id=7&w=400"]);
    expect(input().props.value).toBe("");
    expect(tiles()).toHaveLength(2);
    const uris = root()
      .findAllByType("Image" as never)
      .map((n) => n.props.source.uri);
    expect(uris).toContain("https://images.example.org/p?id=7&w=400");
    expect(texts()).toContain(`Photos (2/${MAX_PHOTOS})`);
  });

  it.each([
    "not a url",
    "ftp://files.example.com/a.jpg",
    "javascript:alert(1)",
    "data:image/png;base64,AAAA",
    "   ",
  ])("rejects %j with an inline error, keeps the list and keeps the text to fix", (bad) => {
    mount([A]);
    type(bad);
    press("Add Photo");
    expect(onChange).not.toHaveBeenCalled();
    expect(root().findByProps({ testID: "photos-error" })).toBeTruthy();
    expect(input().props.value).toBe(bad);
  });

  it("rejects a duplicate of a photo already in the list", () => {
    mount([A]);
    type(` ${A} `);
    press("Add Photo");
    expect(onChange).not.toHaveBeenCalled();
    expect(texts().some((t) => /already added/i.test(t))).toBe(true);
  });

  it("at the limit both add buttons are disabled and the input is read-only", () => {
    const six = Array.from({ length: MAX_PHOTOS }, (_, i) => `https://x.test/${i}`);
    mount(six);
    expect(texts()).toContain(`Photos (${MAX_PHOTOS}/${MAX_PHOTOS})`);
    expect(byTitle("Add Photo").props.disabled).toBe(true);
    expect(byTitle("Add random photo").props.disabled).toBe(true);
    expect(input().props.editable).toBe(false);
    press("Add Photo");
    press("Add random photo");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("one under the limit still allows adding", () => {
    mount(Array.from({ length: MAX_PHOTOS - 1 }, (_, i) => `https://x.test/${i}`));
    expect(byTitle("Add Photo").props.disabled).toBe(false);
    expect(byTitle("Add random photo").props.disabled).toBe(false);
    press("Add random photo");
    expect(photos).toHaveLength(MAX_PHOTOS);
  });

  it("each photo has a remove (x) button, except that the last one cannot be removed when minPhotos is 1", () => {
    mount([A, "https://x.test/b"]);
    act(() => root().findAllByProps({ testID: "photo-remove" })[0]!.props.onPress());
    expect(photos).toEqual(["https://x.test/b"]);
    act(() => root().findAllByProps({ testID: "photo-remove" })[0]!.props.onPress());
    expect(photos).toEqual(["https://x.test/b"]); // unchanged
    expect(texts().some((t) => /keep at least one photo/i.test(t))).toBe(true);
  });

  it("with minPhotos 0 (first-time setup) the last photo can be removed", () => {
    mount([A], 0);
    act(() => root().findByProps({ testID: "photo-remove" }).props.onPress());
    expect(photos).toEqual([]);
  });

  it("shows a visual indicator when an image fails to load", () => {
    mount([A]);
    expect(root().findAllByProps({ testID: "photo-failed" })).toHaveLength(0);
    act(() =>
      root()
        .findByType("Image" as never)
        .props.onError(),
    );
    expect(root().findAllByProps({ testID: "photo-failed" })).toHaveLength(1);
  });

  it("shows an error handed down by the parent", () => {
    photos = [];
    act(() => {
      renderer = create(
        <PhotoListEditor
          photos={[]}
          onChange={onChange}
          error="Add at least one photo to start swiping"
        />,
      );
    });
    expect(texts()).toContain("Add at least one photo to start swiping");
  });
});
