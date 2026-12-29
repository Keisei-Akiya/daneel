import { expect, test } from "@playwright/test";

const artifact = { jobId: "artifact-profile-1", imageUrl: "/artifact-profile-image.png" };
const image = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/6x8AAAAASUVORK5CYII=",
  "base64",
);

const mockArtifacts = async (page: import("@playwright/test").Page) => {
  await page.route("**/api/results**", (route) =>
    route.fulfill({ json: { artifacts: [artifact], next: null } }),
  );
  await page.route("**/artifact-profile-image.png**", (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: image }),
  );
};

test("プロファイル作成カードでアーティファクトを選び、リロード後も残す", async ({ page }) => {
  await mockArtifacts(page);
  await page.goto("/");
  await page.getByRole("button", { name: "機能を選択" }).click();
  await page.getByRole("button", { name: "プロファイル /profile" }).click();
  await page.getByRole("button", { name: "送信" }).click();
  await page.getByTestId("profile-menu-card").getByRole("button", { name: "作成する" }).click();
  const card = page.getByTestId("profile-upload-card");
  await card.getByRole("button", { name: "アーティファクトから選ぶ" }).click();
  const dialog = page.getByRole("dialog", { name: "アーティファクトを選択" });
  await expect(dialog.getByRole("button", { name: "この画像を選ぶ" })).toBeVisible();
  await dialog.getByRole("button", { name: "この画像を選ぶ" }).click();
  await expect(card.getByRole("img", { name: "選択した画像" })).toHaveAttribute(
    "src",
    artifact.imageUrl,
  );
  await expect(page.getByTestId("profile-upload-card")).toHaveCount(1);
  await page.reload();
  await expect(
    page.getByTestId("profile-upload-card").getByRole("img", { name: "選択した画像" }),
  ).toHaveAttribute("src", artifact.imageUrl);
});

test("拡大画面から画像入りの新しいプロファイル作成会話へ移る", async ({ page }) => {
  await mockArtifacts(page);
  await page.goto("/artifacts");
  await page.getByRole("button", { name: "拡大する" }).click();
  await page
    .getByRole("dialog", { name: "アーティファクトの拡大" })
    .getByRole("button", { name: "プロファイルにする" })
    .click();
  await expect(page).toHaveURL(/\/chat\//);
  await expect(
    page.locator(".msg.user").getByText("プロファイルを作成", { exact: true }),
  ).toBeVisible();
  const card = page.getByTestId("profile-upload-card");
  await expect(card.getByRole("img", { name: "選択した画像" })).toHaveAttribute(
    "src",
    artifact.imageUrl,
  );
  await expect(card.locator('input[name="image"]')).toHaveCount(0);
  await card.getByRole("button", { name: "端末の画像を使う" }).click();
  await expect(card.locator('input[name="image"]')).toBeVisible();
  await card.getByRole("button", { name: "アーティファクトから選ぶ" }).click();
  await page
    .getByRole("dialog", { name: "アーティファクトを選択" })
    .getByRole("button", { name: "この画像を選ぶ" })
    .click();
  await expect(card.locator('input[name="image"]')).toHaveCount(0);
  await card.getByLabel("名前").fill("artifact-profile-test");
  let releaseImage!: () => void;
  const imageFetch = new Promise<void>((resolve) => (releaseImage = resolve));
  await page.route("**/artifact-profile-image.png**", async (route) => {
    await imageFetch;
    await route.fulfill({ status: 200, contentType: "image/png", body: image });
  });
  await page.route("**/api/profiles**", (route) =>
    route.fulfill({
      json: {
        profile: {
          id: "created-from-artifact",
          name: "artifact-profile-test",
          description: "",
          mediaType: "image/png",
          createdAt: "now",
        },
      },
    }),
  );
  const submit = card.getByRole("button", { name: "アップロードして作成" });
  await submit.click();
  await expect(submit).toBeDisabled();
  releaseImage();
  await expect(page.getByTestId("profile-created-card")).toBeVisible();
});
