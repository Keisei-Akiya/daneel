import type { JobProgress, Seed } from "@daneel/contracts";

export const MAX_SOURCE_BYTES = 16 * 1024 * 1024;
export const MAX_OUTPUT_BYTES = 8 * 1024 * 1024;

/** Ingredients: the two images of the current Recipe, by role. */
export type ImageEditRequest = Readonly<{
  prompt: string;
  seed: Seed;
  face: Uint8Array;
  clothesPose: Uint8Array;
}>;

/** Runs a Recipe's workflow. Returns a PNG. */
export type ImageGenerator = Readonly<{
  generate(
    request: ImageEditRequest,
    onProgress?: (progress: JobProgress) => void,
  ): Promise<Uint8Array>;
}>;

/** Turns an uploaded image into the PNG a generator accepts. Throws InputError on bad input. */
export type ImageNormalizer = (source: Uint8Array) => Promise<Uint8Array>;

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

export const isPng = (bytes: Uint8Array): boolean =>
  bytes.length >= PNG_SIGNATURE.length && PNG_SIGNATURE.every((byte, i) => bytes[i] === byte);
