import { expect, test } from "bun:test";
import { MAX_IMAGE_BYTES } from "@/modules/profile/domain";
import { checkProfileContentLength } from "@/modules/profile/features/upload-profile/server/rules";

test("content-length が必要で、妥当な上限内の値だけ通す", () => {
  expect(checkProfileContentLength(undefined)).toBe("length-required");
  expect(checkProfileContentLength("0")).toBe("ok");
  expect(checkProfileContentLength(String(MAX_IMAGE_BYTES + 64 * 1024))).toBe("ok");
  expect(checkProfileContentLength(String(MAX_IMAGE_BYTES + 64 * 1024 + 1))).toBe("too-large");
  expect(checkProfileContentLength("invalid")).toBe("invalid-length");
  expect(checkProfileContentLength("9007199254740992")).toBe("invalid-length");
});
