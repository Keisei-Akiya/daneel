import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const recipe = {
  name: "e2e-ok",
  workflow: {
    nodes: [{ id: "a", type: "text_to_image", inputs: {} }],
    output: { node: "a", output: "image" },
  },
  promptTemplate: "x",
  slots: [{ name: "image_1", label: "元の画像", min: 1, max: 1 }],
  ui: { fields: [] },
};

test.beforeAll(async ({ request }) => {
  await request.get("/");
  const res = await request.put("/api/recipes", { data: recipe });
  expect(res.status()).toBe(200);
});

test("artifact は読み取りを通し、書き込みはトークンなしで拒否する", async ({ request }) => {
  const read = await request.get("/api/artifacts/e2e/nonexistent");
  const write = await request.put("/api/artifacts/e2e/upload", {
    headers: { "content-type": "image/png" },
    data: "x",
  });
  expect([read.status(), write.status()]).toEqual([404, 401]);
});

test("画像生成を送り、レシピを選んで画像を渡すと生成が始まる", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "機能を選択" }).click();
  await page.getByRole("button", { name: /画像生成/ }).click();
  await page.getByRole("textbox", { name: "メッセージ" }).fill("猫");
  await page.getByRole("button", { name: "送信" }).click();
  await page.getByRole("button", { name: "e2e-ok", exact: true }).click();
  const generate = page.getByRole("button", { name: "生成", exact: true });
  await expect(generate).toBeDisabled();
  await page.getByLabel("元の画像").setInputFiles("apps/modal/tests/fixtures/image_1.png");
  await generate.click();
  await expect(page.getByText(/生成中|生成に失敗しました/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("img", { name: "元の画像のプレビュー" })).toBeVisible();
  await page.reload();
  await expect(page.getByText(/生成中|生成に失敗しました/)).toBeVisible();
});

test("画像の枠でプロファイルを選ぶと、その画像を入れた生成カードが下に追加される", async ({
  page,
  request,
}) => {
  const created = await request.post("/api/profiles", {
    multipart: {
      name: "e2e-pick",
      description: "",
      image: {
        name: "a.png",
        mimeType: "image/png",
        buffer: readFileSync("apps/modal/tests/fixtures/image_1.png"),
      },
    },
  });
  expect(created.ok()).toBe(true);

  await page.goto("/");
  await page.getByRole("button", { name: "機能を選択" }).click();
  await page.getByRole("button", { name: /画像生成/ }).click();
  await page.getByRole("textbox", { name: "メッセージ" }).fill("猫");
  await page.getByRole("button", { name: "送信" }).click();
  await page.getByRole("button", { name: "e2e-ok", exact: true }).click();
  await page.getByRole("button", { name: "プロファイルから選ぶ" }).click();
  await page.getByTestId("profile-categories-card").getByRole("button", { name: "未分類" }).click();
  await page.getByRole("button", { name: "e2e-pickを使う" }).first().click();

  const generate = page.getByRole("button", { name: "生成", exact: true });
  await expect(generate).toHaveCount(2);
  await expect(generate.first()).toBeDisabled();
  await expect(generate.last()).toBeEnabled();
  await generate.last().click();
  await expect(page.getByText(/生成中|生成に失敗しました/)).toBeVisible({ timeout: 30_000 });
});

test("レシピを一覧から編集し、崩れた JSON は弾いて、直すと保存できる", async ({
  page,
  request,
}) => {
  const res = await request.put("/api/recipes", { data: { ...recipe, name: "e2e-edit" } });
  expect(res.status()).toBe(200);

  await page.goto("/");
  await page.getByRole("button", { name: "機能を選択" }).click();
  await page.getByRole("button", { name: /画像生成/ }).click();
  await page.getByRole("textbox", { name: "メッセージ" }).fill("猫");
  await page.getByRole("button", { name: "送信" }).click();
  await page.getByRole("button", { name: "e2e-editを編集" }).click();

  const card = page.getByTestId("recipe-edit-card");
  const json = card.getByLabel("JSON");
  const original = await json.inputValue();
  await json.fill("{ 崩れた");
  await card.getByRole("button", { name: "保存" }).click();
  await expect(card.getByRole("alert")).toHaveText("JSON の形式が崩れています。");

  await json.fill(original);
  await card.getByLabel("名前").fill("e2e-renamed");
  await card.getByLabel("説明").fill("編集した説明");
  await card.getByRole("button", { name: "保存" }).click();
  await expect(page.getByText("レシピ「e2e-renamed」を保存しました。")).toBeVisible();
  await expect(page.getByRole("button", { name: "e2e-renamed", exact: true }).last()).toContainText(
    "編集した説明",
  );
  const stored = await (await request.get("/api/recipes/e2e-renamed")).json();
  expect(JSON.parse(stored.body).description).toBe("編集した説明");
  expect((await request.get("/api/recipes/e2e-edit")).status()).toBe(404);
});
