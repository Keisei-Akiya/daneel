import { describe, expect, test } from "vitest";
import { createModalGenerator, InputError, type ImageEditRequest } from "../src/index.ts";
import { decodeModalPng, latestProgress, serializeModalRequest } from "../src/imagine/modal.ts";
import { PNG } from "./memory.ts";

const request = {
  prompt: "p",
  seed: 7,
  face: Uint8Array.from([1, 2]),
  clothesPose: Uint8Array.from([3]),
} as ImageEditRequest;

describe("serializeModalRequest", () => {
  test("uses the deployed function's key names with base64 images", () => {
    expect(JSON.parse(serializeModalRequest(request))).toEqual({
      prompt: "p",
      seed: 7,
      face_image: "AQI=",
      clothes_pose_image: "Aw==",
    });
  });
});

describe("decodeModalPng", () => {
  test("accepts a PNG", () => expect(decodeModalPng(PNG)).toBe(PNG));
  test.each([["string"], [Uint8Array.from([1, 2, 3])]])("rejects %s", (value) =>
    expect(() => decodeModalPng(value)).toThrow(),
  );
});

describe("latestProgress", () => {
  test("takes the last valid item and ignores junk", () => {
    expect(
      latestProgress([{ step: 1, max: 4 }, "x", { step: 3, max: 4 }, { step: 9, max: 4 }]),
    ).toEqual({
      step: 3,
      max: 4,
    });
  });
});

describe("createModalGenerator", () => {
  test("passes one JSON string to the function and returns the PNG", async () => {
    const calls: unknown[][] = [];
    const generator = createModalGenerator(async () => ({
      remote: async (args) => (calls.push(args), PNG),
    }));
    expect(await generator.generate(request)).toBe(PNG);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toEqual([serializeModalRequest(request)]);
  });

  test("hides provider errors", async () => {
    const generator = createModalGenerator(async () => ({
      remote: async () => {
        throw new Error("secret token in message");
      },
    }));
    await expect(generator.generate(request)).rejects.toThrow("Modal image generation failed.");
  });

  test("rejects an empty prompt before calling Modal", async () => {
    const generator = createModalGenerator(async () => {
      throw new Error("must not be called");
    });
    await expect(generator.generate({ ...request, prompt: " " })).rejects.toThrow(InputError);
  });

  test("relays queue progress while the call runs", async () => {
    const seen: unknown[] = [];
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const generator = createModalGenerator(
      async () => ({ remote: async () => (await gate, PNG) }),
      "app",
      "fn",
      async () => ({
        getMany: async () => [{ step: 2, max: 4 }],
      }),
    );
    const running = generator.generate(request, (progress) => {
      seen.push(progress);
      release();
    });
    await running;
    expect(seen[0]).toEqual({ step: 2, max: 4 });
  });
});
