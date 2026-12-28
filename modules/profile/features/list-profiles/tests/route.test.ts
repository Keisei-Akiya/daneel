import { expect, mock, test } from "bun:test";

let categoryFilter: string | undefined;
let uncategorizedFilter = false;
let categoryExists = true;
mock.module("@/modules/profile/features/list-profiles/server/image-persistence", () => ({
  getProfileImage: async () => null,
}));
mock.module("@/modules/profile/features/list-profiles/server/persistence", () => ({
  listCategories: async () => [{ id: "category-1", name: "人物" }],
  listProfiles: async (categoryId?: string, uncategorized?: boolean) => {
    categoryFilter = categoryId;
    uncategorizedFilter = uncategorized ?? false;
    return [];
  },
}));
mock.module("@/modules/profile/database/queries", () => ({
  getCategory: async () => (categoryExists ? { id: "category-1" } : undefined),
}));

const { listProfilesRoutes } =
  await import("@/modules/profile/features/list-profiles/server/route");

test("分類指定で該当分類の一覧に絞る", async () => {
  const response = await listProfilesRoutes.request("/profiles?categoryId=category-1");
  expect(response.status).toBe(200);
  expect(categoryFilter).toBe("category-1");
  expect(uncategorizedFilter).toBe(false);
});

test("未分類を指定できる", async () => {
  const response = await listProfilesRoutes.request("/profiles?uncategorized=true");
  expect(response.status).toBe(200);
  expect(categoryFilter).toBeUndefined();
  expect(uncategorizedFilter).toBe(true);
});

test("存在しない分類 id は 400", async () => {
  categoryExists = false;
  const response = await listProfilesRoutes.request("/profiles?categoryId=missing");
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error: "category-not-found" });
});
