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
  await page.getByRole("button", { name: "e2e-ok" }).click();
  const generate = page.getByRole("button", { name: "生成", exact: true });
  await expect(generate).toBeDisabled();
  await page.getByLabel("元の画像").setInputFiles("apps/modal/tests/fixtures/image_1.png");
  await generate.click();
  await expect(page.getByText(/生成中|生成に失敗しました/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("img", { name: "元の画像のプレビュー" })).toBeVisible();
  await page.reload();
  await expect(page.getByText(/生成中|生成に失敗しました/)).toBeVisible();
});
