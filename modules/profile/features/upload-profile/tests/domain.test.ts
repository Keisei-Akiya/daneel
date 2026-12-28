import { expect, test } from "bun:test";
import { detectImageType, parseProfileInput } from "@/modules/profile/domain";

test("profile input trims names and rejects empty names", () => {
  expect(parseProfileInput({ name: " Alice ", description: "portrait" })).toMatchObject({
    success: true,
    output: { name: "Alice", description: "portrait" },
  });
  expect(parseProfileInput({ name: "  ", description: "" }).success).toBe(false);
});

test("image type is determined from file bytes", () => {
  expect(detectImageType(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]))).toBe("image/png");
  expect(detectImageType(new Uint8Array([255, 216, 255]))).toBe("image/jpeg");
  expect(detectImageType(new TextEncoder().encode("not an image"))).toBeUndefined();
});
