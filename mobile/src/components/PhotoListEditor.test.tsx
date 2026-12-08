import { createElement } from "react";
import { act, create, type ReactTestInstance } from "react-test-renderer";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_PHOTOS } from "@hackrift/shared";

const h = vi.hoisted(() => ({
  perm: vi.fn(),
  launch: vi.fn(),
  alert: vi.fn(),
}));
vi.mock("expo-image-picker", () => ({
  requestMediaLibraryPermissionsAsync: h.perm,
  launchImageLibraryAsync: h.launch,
}));
// react-native cannot load in Node: replace its primitives with host strings so the real component logic renders.
vi.mock("react-native", () => ({
  Image: "Image",
  Pressable: "Pressable",
  Text: "Text",
  View: "View",
  Alert: { alert: h.alert },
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

let photos: string[];
let renderer: ReturnType<typeof create>;
const onChange = vi.fn((next: string[]) => {
  photos = next;
  act(() => renderer.update(<PhotoListEditor photos={photos} onChange={onChange} />));
});
const mount = (initial: string[]) => {
  photos = initial;
  act(() => {
    renderer = create(<PhotoListEditor photos={photos} onChange={onChange} />);
  });
};
const root = () => renderer.root;
const byTitle = (t: string): ReactTestInstance =>
  root().find((n) => (n.type as unknown) === "button-mock" && n.props.title === t);
const press = async (t: string) => {
  await act(async () => {
    byTitle(t).props.onPress?.();
  });
};
const texts = () =>
  root()
    .findAll((n) => (n.type as unknown) === "Text")
    .map((n) => n.children.join(""));
const tiles = () => root().findAll((n) => n.props.testID === "photo-tile");

const PICK = {
  canceled: false,
  assets: [{ base64: "QUJD", mimeType: "image/jpeg", uri: "file:///x.jpg" }],
};

beforeEach(() => {
  onChange.mockClear();
  h.perm.mockReset().mockResolvedValue({ granted: true });
  h.launch.mockReset().mockResolvedValue(PICK);
  h.alert.mockReset();
});

describe("PhotoListEditor", () => {
  it("offers only the gallery button: no random-photo button and no URL input", () => {
    mount([]);
    const titles = root()
      .findAll((n) => (n.type as unknown) === "button-mock")
      .map((n) => n.props.title);
    expect(titles).toEqual(["Add Photo from Gallery"]);
    expect(root().findAll((n) => (n.type as unknown) === "TextInput")).toHaveLength(0);
    expect(texts()).toContain(`Photos (0/${MAX_PHOTOS})`);
  });

  it("asks for permission, opens the picker with the agreed options and stores a base64 data URI", async () => {
    mount([]);
    await press("Add Photo from Gallery");
    expect(h.perm).toHaveBeenCalledTimes(1);
    expect(h.launch).toHaveBeenCalledWith({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [4, 5],
      quality: 0.4,
      base64: true,
    });
    expect(onChange).toHaveBeenCalledWith(["data:image/jpeg;base64,QUJD"]);
    // the new photo is rendered straight away, as an <Image> with the data URI
    expect(tiles()).toHaveLength(1);
    expect(root().findByType("Image" as never).props.source.uri).toBe(
      "data:image/jpeg;base64,QUJD",
    );
    expect(texts()).toContain(`Photos (1/${MAX_PHOTOS})`);
  });

  it("uses the asset's mime type in the data URI, and falls back to image/jpeg", async () => {
    mount([]);
    h.launch.mockResolvedValueOnce({
      canceled: false,
      assets: [{ base64: "UE5H", mimeType: "image/png" }],
    });
    await press("Add Photo from Gallery");
    h.launch.mockResolvedValueOnce({ canceled: false, assets: [{ base64: "SlBH" }] });
    await press("Add Photo from Gallery");
    expect(photos).toEqual(["data:image/png;base64,UE5H", "data:image/jpeg;base64,SlBH"]);
  });

  it("shows a friendly alert and never opens the picker when permission is denied", async () => {
    h.perm.mockResolvedValue({ granted: false });
    mount([]);
    await press("Add Photo from Gallery");
    expect(h.alert).toHaveBeenCalledTimes(1);
    expect(h.alert.mock.calls[0]![1]).toMatch(/access to your photos/i);
    expect(h.launch).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("does nothing when the user cancels the picker", async () => {
    h.launch.mockResolvedValue({ canceled: true, assets: null });
    mount([]);
    await press("Add Photo from Gallery");
    expect(onChange).not.toHaveBeenCalled();
    expect(root().findAll((n) => n.props.testID === "photos-error")).toHaveLength(0);
  });

  it("shows an inline error if the picker returns no image data, or throws", async () => {
    h.launch.mockResolvedValueOnce({ canceled: false, assets: [{ base64: null }] });
    mount([]);
    await press("Add Photo from Gallery");
    expect(texts().some((t) => /could not read that photo/i.test(t))).toBe(true);
    h.launch.mockRejectedValueOnce(new Error("boom"));
    await press("Add Photo from Gallery");
    expect(texts().some((t) => /could not open your photos/i.test(t))).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("disables the button at the limit and never opens the picker", async () => {
    mount(Array.from({ length: MAX_PHOTOS }, (_, i) => `https://x.test/${i}`));
    expect(texts()).toContain(`Photos (${MAX_PHOTOS}/${MAX_PHOTOS})`);
    expect(byTitle("Add Photo from Gallery").props.disabled).toBe(true);
    await press("Add Photo from Gallery");
    expect(h.perm).not.toHaveBeenCalled();
  });

  it("one under the limit still allows adding", async () => {
    mount(Array.from({ length: MAX_PHOTOS - 1 }, (_, i) => `https://x.test/${i}`));
    expect(byTitle("Add Photo from Gallery").props.disabled).toBe(false);
    await press("Add Photo from Gallery");
    expect(photos).toHaveLength(MAX_PHOTOS);
  });

  it("every photo, including the last one, can be removed (profiles may have zero photos)", () => {
    mount(["https://x.test/a", "https://x.test/b"]);
    act(() => root().findAllByProps({ testID: "photo-remove" })[0]!.props.onPress());
    expect(photos).toEqual(["https://x.test/b"]);
    act(() => root().findByProps({ testID: "photo-remove" }).props.onPress());
    expect(photos).toEqual([]);
    expect(texts().some((t) => /photos are optional/i.test(t))).toBe(true);
  });

  it("shows a visual indicator when an image fails to load", () => {
    mount(["https://x.test/a"]);
    expect(root().findAllByProps({ testID: "photo-failed" })).toHaveLength(0);
    act(() =>
      root()
        .findByType("Image" as never)
        .props.onError(),
    );
    expect(root().findAllByProps({ testID: "photo-failed" })).toHaveLength(1);
  });

  it("shows an error handed down by the parent", () => {
    act(() => {
      renderer = create(<PhotoListEditor photos={[]} onChange={onChange} error="Server said no" />);
    });
    expect(texts()).toContain("Server said no");
  });
});
