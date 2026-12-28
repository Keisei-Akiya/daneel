import { expect, test } from "@playwright/test";

test("チャットのプロファイルカードから作成し、分類別一覧を表示する", async ({ page, request }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "機能を選択" }).click();
  await page.getByRole("button", { name: /プロファイル/ }).click();
  await page.getByRole("button", { name: "送信" }).click();
  await page.getByRole("button", { name: "作成する" }).click();
  await page.getByLabel("名前").fill("e2e-profile");
  await page.getByLabel("説明").fill("e2e description");
  await page.getByLabel("分類（任意）").fill("e2e-category");
  await page.getByLabel("画像").setInputFiles("apps/modal/tests/fixtures/image_1.png");
  await page.getByRole("button", { name: "アップロードして作成" }).click();

  await page.getByRole("button", { name: "一覧を見る" }).click();
  await page.getByRole("button", { name: "e2e-category" }).click();
  const card = page.locator(".profile-card").filter({ hasText: "e2e-profile" });
  await expect(card).toBeVisible();
  await expect(card.getByRole("img", { name: "e2e-profile" })).toHaveAttribute(
    "src",
    /^\/api\/profiles\/.+\/image$/,
  );

  const response = await request.get("/api/profiles?categoryId=not-a-category");
  expect(response.status()).toBe(400);
  const all = await request.get("/api/profiles");
  expect(all.status()).toBe(200);
  const { profiles } = await all.json();
  const created = profiles.find((profile: { name: string }) => profile.name === "e2e-profile");
  expect(created).toBeDefined();
  expect(created).not.toHaveProperty("storageKey");
  const image = await request.get(`/api/profiles/${created.id}/image`);
  expect(image.status()).toBe(200);
  expect(image.headers()["content-type"]).toMatch(/^image\/png/);
});
