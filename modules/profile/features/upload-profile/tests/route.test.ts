import { expect, mock, test } from "bun:test";

mock.module("@/modules/profile/features/upload-profile/server/persistence", () => ({
  deleteProfileImage: async () => {},
  insertProfile: async () => undefined,
  putProfileImage: async () => {},
}));
mock.module("@/modules/profile/database/queries", () => ({
  getCategory: async () => undefined,
}));

const { uploadProfileRoutes } =
  await import("@/modules/profile/features/upload-profile/server/route");

test("content-length が無いアップロードは 411 を返す", async () => {
  const response = await uploadProfileRoutes.request("/profiles", { method: "POST" });
  expect(response.status).toBe(411);
  expect(await response.json()).toEqual({ error: "length-required" });
});
