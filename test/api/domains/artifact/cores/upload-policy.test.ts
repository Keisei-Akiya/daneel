import { expect, test } from "bun:test";
import {
  MAX_ARTIFACT_BYTES,
  checkUpload,
} from "../../../../../src/api/domains/artifact/cores/upload-policy";

test("許可した型と上限内だけ通す", () => {
  expect(checkUpload("10", "image/png")).toBe("ok");
  expect(checkUpload("10", "Image/PNG; charset=x")).toBe("ok");
  expect(checkUpload(String(MAX_ARTIFACT_BYTES), "image/webp")).toBe("ok");
});

test("長さ不明・超過・許可外の型は拒否する", () => {
  expect(checkUpload(undefined, "image/png")).toBe("length-required");
  expect(checkUpload("abc", "image/png")).toBe("length-required");
  expect(checkUpload(String(MAX_ARTIFACT_BYTES + 1), "image/png")).toBe("too-large");
  expect(checkUpload("10", "text/html")).toBe("type-not-allowed");
  expect(checkUpload("10", undefined)).toBe("type-not-allowed");
});
