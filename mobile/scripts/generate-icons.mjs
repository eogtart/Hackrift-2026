// Renders assets/logo.svg into the real PNGs Expo needs. Run: npm run assets -w @hackrift/mobile
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";

const assets = join(dirname(fileURLToPath(import.meta.url)), "..", "assets");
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
];

for (const [file, size, opts] of targets) {
  const png = new Resvg(variant(opts), { fitTo: { mode: "width", value: size } }).render().asPng();
  writeFileSync(join(assets, file), png);
  console.log(file, size, `${png.length} bytes`);
}
