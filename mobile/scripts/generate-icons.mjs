// Renders assets/logo.svg into the real PNGs Expo needs. Run: npm run assets -w @hackrift/mobile
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const assets = join(root, "assets");
const publicDir = join(root, "public"); // copied as-is into the web build
const svg = readFileSync(join(assets, "logo.svg"), "utf8");
const BG = /<rect id="bg"[^>]*\/>/;
const MARK = /<g id="mark"/;

/** scale > 1 zooms the mark, < 1 shrinks it (about the centre). */
const variant = ({ background, scale }) => {
  let out = background ? svg : svg.replace(BG, "");
  if (scale !== 1) {
    const t = `translate(512 512) scale(${scale}) translate(-512 -512)`;
    out = out
      .replace(MARK, `<g transform="${t}"><g id="mark"`)
      .replace("</g>\n</svg>", "</g></g>\n</svg>");
  }
  return out;
};

const targets = [
  // Full-bleed blue square with the mark (iOS icon, store listing).
  ["icon.png", 1024, { background: true, scale: 1 }],
  // Android adaptive foreground: transparent, mark kept inside the ~66% safe zone; blue comes from app.json.
  ["adaptive-icon.png", 1024, { background: false, scale: 0.8 }],
  // Splash: transparent mark; blue comes from the splash backgroundColor.
  ["splash-icon.png", 1024, { background: false, scale: 0.9 }],
  ["favicon.png", 48, { background: true, scale: 1 }],
  // PWA (web app manifest, add to home screen). Maskable icons get extra padding: platforms crop them to a circle/squircle.
  ["../public/icon-192.png", 192, { background: true, scale: 1 }],
  ["../public/icon-512.png", 512, { background: true, scale: 1 }],
  ["../public/icon-maskable-512.png", 512, { background: true, scale: 0.8 }],
  ["../public/apple-touch-icon.png", 180, { background: true, scale: 1 }],
];
mkdirSync(publicDir, { recursive: true });

for (const [file, size, opts] of targets) {
  const png = new Resvg(variant(opts), { fitTo: { mode: "width", value: size } }).render().asPng();
  writeFileSync(join(assets, file), png);
  console.log(file, size, `${png.length} bytes`);
}
