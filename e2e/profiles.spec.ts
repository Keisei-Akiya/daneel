import { expect, test } from "@playwright/test";

test("プロファイル画像をアップロードすると一覧に画像つきで表示する", async ({ page, request }) => {
  await page.goto("/profiles");
  await page.getByLabel("名前").fill("e2e-profile");
  await page.getByLabel("説明").fill("e2e description");
  await page.getByLabel("画像").setInputFiles("apps/modal/tests/fixtures/image_1.png");
  await page.getByRole("button", { name: "アップロードして作成" }).click();

  const card = page.locator(".profile-card").filter({ hasText: "e2e-profile" });
  await expect(card).toBeVisible();
  await expect(card.getByRole("img", { name: "e2e-profile" })).toHaveAttribute(
    "src",
    /^\/api\/profiles\/.+\/image$/,
  );

  const response = await request.get("/api/profiles");
  expect(response.status()).toBe(200);
  const { profiles } = await response.json();
  const created = profiles.find((profile: { name: string }) => profile.name === "e2e-profile");
  expect(created).toBeDefined();
  expect(created).not.toHaveProperty("storageKey");
  const image = await request.get(`/api/profiles/${created.id}/image`);
  expect(image.status()).toBe(200);
  expect(image.headers()["content-type"]).toMatch(/^image\/png/);
});
