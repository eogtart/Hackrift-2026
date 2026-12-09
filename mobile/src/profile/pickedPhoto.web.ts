import { MAX_PHOTO_DATA_URI_LENGTH } from "@hackrift/shared";
import { photoDataUri, type PickedAsset } from "./profileEditLogic";

/** Longest side of a profile photo in the browser, and the quality steps tried until it fits the server's limit. */
const START_SIDE = 1000;
const START_QUALITY = 0.8;
/** Small photos are kept as they are. */
const SMALL_ENOUGH = 250_000;

/** Scales (w, h) down so the longer side is at most `max`, keeping the aspect ratio. Never scales up. */
export function fitWithin(w: number, h: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

export type Shrink = (dataUri: string, maxSide: number, quality: number) => Promise<string>;

/** Redraws the image on a canvas at a smaller size and re-encodes it as JPEG. */
export const shrinkWithCanvas: Shrink = (dataUri, maxSide, quality) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const { width, height } = fitWithin(img.naturalWidth, img.naturalHeight, maxSide);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Canvas is not available"));
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => reject(new Error("Could not decode the image"));
    img.src = dataUri;
  });

/**
 * Web version: the browser's file picker returns the original file (often several MB, and expo-image-picker ignores
 * `quality` there), which would be rejected by the server's size limit. So the photo is shrunk on a canvas until the
 * data URI fits, then stored as base64 exactly like on a phone. Null when it cannot be read or made small enough.
 */
export async function pickedPhotoToDataUri(
  asset: PickedAsset & { uri?: string | null },
  shrink: Shrink = shrinkWithCanvas,
): Promise<string | null> {
  const raw = photoDataUri(asset) ?? (asset.uri?.startsWith("data:image/") ? asset.uri : null);
  if (!raw) return null;
  if (raw.length <= SMALL_ENOUGH) return raw;
  let side = START_SIDE;
  let quality = START_QUALITY;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const out = await shrink(raw, side, quality);
      if (out.length <= MAX_PHOTO_DATA_URI_LENGTH * 0.9) return out;
    } catch {
      return raw.length <= MAX_PHOTO_DATA_URI_LENGTH ? raw : null;
    }
    side = Math.round(side * 0.75);
    quality = Math.max(0.5, quality - 0.1);
  }
  return null;
}
