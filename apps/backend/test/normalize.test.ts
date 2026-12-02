import sharp from "sharp";
import { describe, expect, test } from "vitest";
import { InputError } from "../src/index.ts";
import { normalizePng } from "../src/imagine/normalize.ts";
import { PNG } from "./memory.ts";

const jpeg = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: "#f00" } })
    .jpeg()
    .toBuffer();

describe("normalizePng", () => {
  test("converts a JPEG to a PNG", async () => {
    const out = await normalizePng(await jpeg(64, 48));
    expect((await sharp(out).metadata()).format).toBe("png");
  });

  test("shrinks an oversize edge to 2048 px", async () => {
    const out = await normalizePng(await jpeg(4096, 1024));
    expect((await sharp(out).metadata()).width).toBe(2048);
  });

  test("rejects bytes that are not an image", async () => {
    await expect(normalizePng(Uint8Array.from([1, 2, 3]))).rejects.toThrow(InputError);
    await expect(normalizePng(PNG)).rejects.toThrow(InputError);
  });

  test("rejects an empty source", async () => {
    await expect(normalizePng(new Uint8Array(0))).rejects.toThrow(InputError);
  });
});
