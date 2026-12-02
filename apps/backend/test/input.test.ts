import { describe, expect, test } from "vitest";
import { InputError, parseSeed, validatePrompt } from "../src/index.ts";

describe("parseSeed", () => {
  test("empty means unset", () => expect(parseSeed("")).toBeUndefined());
  test("accepts a non-negative integer", () => expect(parseSeed("42")).toBe(42));
  test.each(["-1", "1.5", "abc", "9007199254740993"])("rejects %s", (value) =>
    expect(() => parseSeed(value)).toThrow(InputError),
  );
});

describe("validatePrompt", () => {
  test("trims", () => expect(validatePrompt("  hi  ")).toBe("hi"));
  test("empty falls back to the identity prompt", () =>
    expect(validatePrompt("  ")).toContain("face image as the identity reference"));
  test("1000 characters pass, 1001 fail", () => {
    expect(validatePrompt("a".repeat(1000))).toHaveLength(1000);
    expect(() => validatePrompt("a".repeat(1001))).toThrow(InputError);
  });
});
