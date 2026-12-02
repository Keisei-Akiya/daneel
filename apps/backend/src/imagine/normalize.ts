import sharp from "sharp";
import { InputError } from "./input.ts";
import { MAX_OUTPUT_BYTES, MAX_SOURCE_BYTES, type ImageNormalizer } from "./generator.ts";

export const MAX_INPUT_PIXELS = 30_000_000;
export const MAX_EDGE = 2048;
const MIN_EDGE = 512;
const ALLOWED_FORMATS = new Set(["jpeg", "png", "webp", "heif", "avif"]);
const SHARP_OPTIONS = {
  failOn: "error",
  limitInputPixels: MAX_INPUT_PIXELS,
  sequentialRead: true,
} as const;

// Not exported from the package index: sharp is native and does not run in a Worker.
// ponytail: Node-only adapter. Needs a Worker-safe replacement before deploy (ADR 0022).
export const normalizePng: ImageNormalizer = async (source) => {
  if (source.length === 0 || source.length > MAX_SOURCE_BYTES) {
    throw new InputError("Each source image must be between 1 byte and 16 MiB.");
  }
  try {
    const metadata = await sharp(source, SHARP_OPTIONS).metadata();
    if (!metadata.format || !ALLOWED_FORMATS.has(metadata.format)) {
      throw new InputError("Use a JPEG, PNG, WebP, HEIF/HEIC, or AVIF image.");
    }
    if (
      !metadata.width ||
      !metadata.height ||
      metadata.width * metadata.height > MAX_INPUT_PIXELS
    ) {
      throw new InputError("Image dimensions exceed the 30 megapixel limit.");
    }
    for (let edge = MAX_EDGE; edge >= MIN_EDGE; edge = Math.floor(edge * 0.8)) {
      const png = await sharp(source, SHARP_OPTIONS)
        .rotate()
        .resize({ width: edge, height: edge, fit: "inside", withoutEnlargement: true })
        .png({ compressionLevel: 9 })
        .toBuffer();
      if (png.length <= MAX_OUTPUT_BYTES) return png;
    }
    throw new InputError("Converted PNG exceeds the 8 MiB image contract, even after resizing.");
  } catch (error) {
    if (error instanceof InputError) throw error;
    throw new InputError("Image could not be decoded safely.");
  }
};
