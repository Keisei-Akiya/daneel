import { expect, test } from "bun:test";
import { isAuthorized } from "../../../../../src/api/domains/artifact/cores/authorize";

test("正しい Bearer トークンだけ通す", () => {
  expect(isAuthorized("Bearer s3cret", "s3cret")).toBe(true);
  for (const bad of [
    undefined,
    "",
    "s3cret",
    "Bearer ",
    "Bearer wrong",
    "Bearer s3cret2",
    "Basic s3cret",
  ]) {
    expect(isAuthorized(bad, "s3cret")).toBe(false);
  }
});

test("サーバー側トークンが空なら常に拒否する", () => {
  expect(isAuthorized("Bearer ", "")).toBe(false);
  expect(isAuthorized(undefined, "")).toBe(false);
});
