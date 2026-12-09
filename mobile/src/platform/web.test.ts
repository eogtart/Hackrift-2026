import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_PHOTO_DATA_URI_LENGTH } from "@hackrift/shared";
import { runWebAlert, type AlertButton } from "../platform/webAlert";
import { webDateBounds } from "../profile/birthdate";
import { fitWithin, pickedPhotoToDataUri } from "../profile/pickedPhoto.web";
import { storage } from "../storage/storage.web";

const root = path.join(__dirname, "..", "..");
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");
const readSrc = (rel: string) =>
  read(`src/${rel}`)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "");

describe("web storage (localStorage instead of expo-secure-store)", () => {
  const data = new Map<string, string>();
  beforeEach(() => {
    data.clear();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("stores, reads and removes values", async () => {
    expect(await storage.getItem("hackrift.tokens")).toBeNull();
    await storage.setItem("hackrift.tokens", '{"a":1}');
    expect(await storage.getItem("hackrift.tokens")).toBe('{"a":1}');
    expect(data.get("hackrift.tokens")).toBe('{"a":1}');
    await storage.removeItem("hackrift.tokens");
    expect(await storage.getItem("hackrift.tokens")).toBeNull();
  });
  it("never throws when storage is blocked or full (private mode)", async () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("quota");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    });
    expect(await storage.getItem("k")).toBeNull();
    await expect(storage.setItem("k", "v")).resolves.toBeUndefined();
    await expect(storage.removeItem("k")).resolves.toBeUndefined();
  });
  it("is just a no-op where localStorage does not exist", async () => {
    vi.unstubAllGlobals();
    expect(await storage.getItem("k")).toBeNull();
    await expect(storage.setItem("k", "v")).resolves.toBeUndefined();
  });
  it("the sign-in tokens and the mode cache go through the wrapper, not expo-secure-store directly", () => {
    expect(readSrc("auth/tokenStorage.ts")).toMatch(/from "\.\.\/storage\/storage"/);
    expect(readSrc("mode/modeCache.ts")).toMatch(/from "\.\.\/storage\/storage"/);
    expect(readSrc("auth/tokenStorage.ts")).not.toMatch(/expo-secure-store/);
    expect(readSrc("mode/modeCache.ts")).not.toMatch(/expo-secure-store/);
    expect(readSrc("storage/storage.ts")).toMatch(/expo-secure-store/); // native keeps the keychain
    expect(readSrc("storage/storage.web.ts")).not.toMatch(/expo-secure-store/);
  });
});

describe("Alert.alert on the web", () => {
  const dialogs = () => ({ alert: vi.fn(), confirm: vi.fn(() => true) });
  it("a message without buttons is an alert", () => {
    const d = dialogs();
    runWebAlert("Unmatched", undefined, undefined, d);
    expect(d.alert).toHaveBeenCalledWith("Unmatched");
    runWebAlert("Could not switch mode", "Try again.", [], d);
    expect(d.alert).toHaveBeenLastCalledWith("Could not switch mode\n\nTry again.");
    expect(d.confirm).not.toHaveBeenCalled();
  });
  it("one button: alert, then its action", () => {
    const d = dialogs();
    const onPress = vi.fn();
    runWebAlert("Done", "ok", [{ text: "OK", onPress }], d);
    expect(d.alert).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
  const unmatch = (): AlertButton[] => [
    { text: "Cancel", style: "cancel", onPress: vi.fn() },
    { text: "Unmatch", style: "destructive", onPress: vi.fn() },
  ];
  it("Cancel / Unmatch: OK runs the destructive action only", () => {
    const d = dialogs();
    const b = unmatch();
    runWebAlert("Unmatch Bea?", "Are you sure?", b, d);
    expect(d.confirm).toHaveBeenCalledWith("Unmatch Bea?\n\nAre you sure?");
    expect(b[1]!.onPress).toHaveBeenCalledTimes(1);
    expect(b[0]!.onPress).not.toHaveBeenCalled();
  });
  it("declining runs only the cancel button", () => {
    const d = { alert: vi.fn(), confirm: vi.fn(() => false) };
    const b = unmatch();
    runWebAlert("Unmatch Bea?", "x", b, d);
    expect(b[0]!.onPress).toHaveBeenCalledTimes(1);
    expect(b[1]!.onPress).not.toHaveBeenCalled();
  });
  it("with three buttons the last non-cancel one is the action", () => {
    const d = dialogs();
    const b: AlertButton[] = [
      { text: "Later", onPress: vi.fn() },
      { text: "Cancel", style: "cancel", onPress: vi.fn() },
      { text: "Delete", style: "destructive", onPress: vi.fn() },
    ];
    runWebAlert("t", "m", b, d);
    expect(b[2]!.onPress).toHaveBeenCalledTimes(1);
    expect(b[0]!.onPress).not.toHaveBeenCalled();
  });
  it("is installed on the web build only", () => {
    expect(readSrc("platform/installWebPolyfills.web.ts")).toMatch(/Alert\.alert = /);
    expect(readSrc("platform/installWebPolyfills.ts")).not.toMatch(/Alert/);
    expect(read("index.ts")).toMatch(/import "\.\/src\/platform\/installWebPolyfills"/);
  });
});

describe("photo upload on the web", () => {
  const tiny = { base64: "QUJD", mimeType: "image/png", uri: "data:image/png;base64,QUJD" };
  it("fitWithin keeps the aspect ratio, caps the longer side and never scales up", () => {
    expect(fitWithin(4000, 3000, 1000)).toEqual({ width: 1000, height: 750 });
    expect(fitWithin(3000, 4000, 1000)).toEqual({ width: 750, height: 1000 });
    expect(fitWithin(800, 600, 1000)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(1, 5000, 1000).width).toBe(1);
  });
  it("a small photo is kept as the base64 data URI the server stores", async () => {
    const shrink = vi.fn();
    expect(await pickedPhotoToDataUri(tiny, shrink)).toBe("data:image/png;base64,QUJD");
    expect(shrink).not.toHaveBeenCalled();
  });
  it("falls back to the picker's data: uri when there is no base64", async () => {
    expect(await pickedPhotoToDataUri({ uri: "data:image/jpeg;base64,QUJD" })).toBe(
      "data:image/jpeg;base64,QUJD",
    );
    expect(await pickedPhotoToDataUri({ uri: "blob:http://x/1" })).toBeNull();
    expect(await pickedPhotoToDataUri({})).toBeNull();
  });
  it("a big camera photo is shrunk until it fits the server limit", async () => {
    const big = { base64: "A".repeat(3_000_000), mimeType: "image/jpeg" };
    const small = `data:image/jpeg;base64,${"B".repeat(100_000)}`;
    const shrink = vi.fn(async (_u: string, side: number) =>
      side >= 1000 ? `data:image/jpeg;base64,${"C".repeat(MAX_PHOTO_DATA_URI_LENGTH)}` : small,
    );
    const out = await pickedPhotoToDataUri(big, shrink);
    expect(out).toBe(small);
    expect(shrink.mock.calls.map((c) => c[1])).toEqual([1000, 750]); // tried smaller after the first was still too big
    expect(out!.length).toBeLessThanOrEqual(MAX_PHOTO_DATA_URI_LENGTH);
  });
  it("gives up (null) when it can never be made small enough", async () => {
    const shrink = vi.fn(
      async () => `data:image/jpeg;base64,${"C".repeat(MAX_PHOTO_DATA_URI_LENGTH + 1)}`,
    );
    expect(await pickedPhotoToDataUri({ base64: "A".repeat(2_000_000) }, shrink)).toBeNull();
    expect(shrink).toHaveBeenCalledTimes(5);
  });
  it("if the canvas is unavailable it keeps the original only when that already fits", async () => {
    const fail = vi.fn(async () => {
      throw new Error("no canvas");
    });
    const fits = { base64: "A".repeat(400_000), mimeType: "image/jpeg" };
    expect(await pickedPhotoToDataUri(fits, fail)).toMatch(/^data:image\/jpeg;base64,A/);
    expect(await pickedPhotoToDataUri({ base64: "A".repeat(2_000_000) }, fail)).toBeNull();
  });
  it("the gallery editor goes through pickedPhotoToDataUri (native: unchanged behaviour)", () => {
    expect(readSrc("components/PhotoListEditor.tsx")).toMatch(
      /pickedPhotoToDataUri\(res\.assets\[0\]\)/,
    );
    expect(readSrc("profile/pickedPhoto.ts")).toMatch(/photoDataUri\(asset\)/);
  });
});

describe("birthdate on the web", () => {
  it("the browser date input is limited to 1 Jan 1970 .. today, in local date parts", () => {
    expect(webDateBounds(new Date(2026, 11, 9, 0, 30))).toEqual({
      min: "1970-01-01",
      max: "2026-12-09",
    });
  });
  it("the web field is an <input type=date> with the same value format as on a phone", () => {
    const f = readSrc("components/BirthdatePickerField.web.tsx");
    expect(f).toMatch(/type: "date"/);
    expect(f).toMatch(
      /onChange: \(e: \{ target: \{ value: string \} \}\) => onChange\(e\.target\.value\)/,
    );
    expect(f).not.toMatch(/datetimepicker|toISOString/);
  });
});

describe("push notifications on the web", () => {
  it("the web provider registers nothing and does not import expo-notifications", () => {
    const f = readSrc("push/PushNotificationProvider.web.tsx");
    expect(f).toMatch(/return <>\{children\}<\/>/);
    expect(f).not.toMatch(/expo-notifications|expo-device|pushApi/);
    expect(readSrc("push/PushNotificationProvider.tsx")).toMatch(/expo-notifications/); // native is unchanged
  });
});

describe("PWA configuration", () => {
  const app = JSON.parse(read("app.json")).expo;
  const manifest = JSON.parse(read("public/manifest.json"));
  it("app.json: metro web bundler and the manifest fields", () => {
    expect(app.web).toMatchObject({
      bundler: "metro",
      output: "single",
      name: "KakiCampus",
      shortName: "KakiCampus",
      themeColor: "#1E90FF",
      backgroundColor: "#ffffff",
      display: "standalone",
    });
  });
  it("public/manifest.json matches and has installable icons", () => {
    expect(manifest).toMatchObject({
      name: "KakiCampus",
      short_name: "KakiCampus",
      theme_color: "#1E90FF",
      background_color: "#ffffff",
      display: "standalone",
      start_url: "/",
    });
    const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
    expect(manifest.icons.some((i: { purpose: string }) => i.purpose === "maskable")).toBe(true);
    for (const i of manifest.icons) {
      const file = path.join(root, "public", i.src);
      expect(fs.existsSync(file), i.src).toBe(true);
      expect(fs.readFileSync(file).subarray(1, 4).toString()).toBe("PNG"); // a real PNG, not renamed text
    }
  });
  it("index.html links the manifest and registers the service worker", () => {
    const html = read("public/index.html");
    expect(html).toMatch(/rel="manifest" href="\/manifest\.json"/);
    expect(html).toMatch(/serviceWorker\.register\("\/sw\.js"\)/);
    expect(html).toMatch(/%WEB_TITLE%/);
    expect(fs.existsSync(path.join(root, "public/sw.js"))).toBe(true);
  });
  it("package.json has build:web, and the native scripts are untouched", () => {
    const scripts = JSON.parse(read("package.json")).scripts;
    expect(scripts["build:web"]).toBe("expo export --platform web");
    expect(scripts.android).toBe("expo start --android");
    expect(scripts.ios).toBe("expo start --ios");
  });
  it("hosting configs build from the repo root into mobile/dist with a single-page fallback", () => {
    const vercel = JSON.parse(fs.readFileSync(path.join(root, "..", "vercel.json"), "utf8"));
    expect(vercel.outputDirectory).toBe("mobile/dist");
    expect(vercel.buildCommand).toMatch(/build:shared.*build:web -w @hackrift\/mobile/);
    const netlify = fs.readFileSync(path.join(root, "..", "netlify.toml"), "utf8");
    expect(netlify).toMatch(/publish = "mobile\/dist"/);
    expect(netlify).toMatch(/to = "\/index\.html"/);
  });
});
