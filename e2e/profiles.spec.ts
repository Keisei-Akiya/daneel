import { expect, test } from "@playwright/test";

test("プロファイルカードを会話に追加し、作成した分類の一覧を表示する", async ({
  page,
  request,
}) => {
  await page.goto("/");
  const openMenu = async () => {
    await page.getByRole("button", { name: "機能を選択" }).click();
    await page.getByRole("button", { name: "プロファイル /profile" }).click();
    await page.getByRole("button", { name: "送信" }).click();
  };
  await openMenu();

  const menuCard = page.getByTestId("profile-menu-card").last();
  await expect(menuCard).toBeVisible();
  await menuCard.getByRole("button", { name: "作成する" }).click();
  const uploadCard = page.getByTestId("profile-upload-card");
  await expect(menuCard).toBeVisible();
  await uploadCard.getByLabel("名前").fill("e2e-profile");
  await uploadCard.getByLabel("説明").fill("e2e description");
  await uploadCard.getByLabel("分類").selectOption("new");
  await uploadCard.getByLabel("新しい分類名").fill("e2e-category");
  await uploadCard.getByLabel("画像").setInputFiles("apps/modal/tests/fixtures/image_1.png");
  await uploadCard.getByRole("button", { name: "アップロードして作成" }).click();

  const createdCard = page.getByTestId("profile-created-card");
  await expect(createdCard.getByRole("img", { name: "e2e-profile" })).toHaveAttribute(
    "src",
    /^\/api\/profiles\/.+\/image$/,
  );
  await openMenu();
  await menuCard.getByRole("button", { name: "一覧を見る" }).click();
  const categoriesCard = page.getByTestId("profile-categories-card");
  await expect(menuCard).toBeVisible();
  await categoriesCard.getByRole("button", { name: "e2e-category" }).click();
  const listCard = page.getByTestId("profile-list-card");
  await expect(listCard.getByText("e2e-category", { exact: true })).toBeVisible();
  const profile = listCard.locator(".profile-card").filter({ hasText: "e2e-profile" });
  await expect(profile).toBeVisible();
  await expect(profile.getByRole("img", { name: "e2e-profile" })).toHaveAttribute(
    "src",
    /^\/api\/profiles\/.+\/image$/,
  );

  await openMenu();
  await menuCard.getByRole("button", { name: "作成する" }).click();
  const uploadCards = page.getByTestId("profile-upload-card");
  const secondUpload = uploadCards.nth(1);
  const categorySelect = secondUpload.getByLabel("分類");
  await categorySelect.focus();
  await expect(
    categorySelect.getByRole("option", { name: "e2e-category", exact: true }),
  ).toBeAttached();
  await categorySelect.selectOption({ label: "e2e-category" });
  await secondUpload.getByLabel("名前").fill("e2e-profile-2");
  await secondUpload.getByLabel("画像").setInputFiles("apps/modal/tests/fixtures/image_1.png");
  await secondUpload.getByRole("button", { name: "アップロードして作成" }).click();
  await expect(
    page.getByTestId("profile-created-card").last().getByText("e2e-profile-2"),
  ).toBeVisible();

  const response = await request.get("/api/profiles?categoryId=not-a-category");
  expect(response.status()).toBe(400);
  const all = await request.get("/api/profiles");
  expect(all.status()).toBe(200);
  const { profiles } = await all.json();
  const created = profiles.find((item: { name: string }) => item.name === "e2e-profile");
  expect(created).toBeDefined();
  expect(created).not.toHaveProperty("storageKey");
  const image = await request.get(`/api/profiles/${created.id}/image`);
  expect(image.status()).toBe(200);
  expect(image.headers()["content-type"]).toMatch(/^image\/png/);
});
