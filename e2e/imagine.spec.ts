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

test("画像の枠でプロファイルを選ぶと、ダイアログで選んだ画像がそのカードの枠に入る", async ({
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
  const dialog = page.getByRole("dialog", { name: "プロファイルから選ぶ" });
  const close = dialog.getByRole("button", { name: "閉じる" });
  await expect(close).not.toBeFocused();
  const button = (await close.boundingBox())!;
  const icon = (await close.locator("svg").boundingBox())!;
  expect(icon.x + icon.width / 2).toBeCloseTo(button.x + button.width / 2, 0);
  expect(icon.y + icon.height / 2).toBeCloseTo(button.y + button.height / 2, 0);
  await dialog.getByRole("button", { name: "未分類" }).click();
  await dialog.getByRole("button", { name: "e2e-pickを使う" }).first().click();
  await expect(dialog).toBeHidden();

  const generate = page.getByRole("button", { name: "生成", exact: true });
  await expect(generate).toHaveCount(1);
  await expect(generate).toBeEnabled();
  await page.reload();
  await expect(page.getByRole("img", { name: "元の画像のプレビュー" })).toBeVisible();
  await generate.click();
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

test("レシピを確認して削除し、一覧とセレクタから除く", async ({ page, request }) => {
  const name = "e2e-delete";
  const created = await request.put("/api/recipes", { data: { ...recipe, name } });
  expect(created.status()).toBe(200);

  await page.goto("/");
  await page.getByRole("button", { name: "機能を選択" }).click();
  await page.getByRole("button", { name: /画像生成/ }).click();
  await page.getByRole("textbox", { name: "メッセージ" }).fill("猫");
  await page.getByRole("button", { name: "送信" }).click();
  await page.getByRole("button", { name, exact: true }).click();
  await page.getByLabel("元の画像").setInputFiles("apps/modal/tests/fixtures/image_1.png");
  await page.getByRole("button", { name: "生成", exact: true }).click();
  await expect(page.getByText(`${name} の生成`)).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "機能を選択" }).click();
  await page.getByRole("button", { name: /画像生成/ }).click();
  await page.getByRole("button", { name: "送信" }).click();
  await page
    .getByRole("button", { name: `${name}を編集` })
    .last()
    .click();
  const edit = page.getByTestId("recipe-edit-card").last();
  await edit.getByRole("button", { name: "削除", exact: true }).click();

  const confirmation = page.getByTestId("recipe-delete-card");
  await expect(confirmation).toContainText(`レシピ「${name}」を削除します`);
  await confirmation.getByRole("button", { name: "キャンセル" }).click();
  await expect(page.getByText(`レシピ「${name}」の削除を取り消しました。`)).toBeVisible();
  await page
    .getByRole("button", { name: `${name}を編集` })
    .last()
    .click();
  await page.getByTestId("recipe-edit-card").last().getByRole("button", { name: "削除" }).click();
  await page
    .getByTestId("recipe-delete-card")
    .last()
    .getByRole("button", { name: "削除する" })
    .click();

  await expect(page.getByText(`レシピ「${name}」を削除しました。`)).toBeVisible();
  await expect(page.getByText(`${name} の生成`)).toBeVisible();
  await expect(page.getByRole("button", { name: `${name}を編集` })).toHaveCount(0);
  await expect(page.getByRole("button", { name, exact: true })).toHaveCount(0);
  expect((await request.get(`/api/recipes/${name}`)).status()).toBe(404);
});

test("一覧の追加ボタンからファイルで登録し、編集でファイルに置き換える", async ({
  page,
  request,
}) => {
  const file = (body: unknown) => ({
    name: "r.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(body)),
  });
  await page.goto("/");
  await page.getByRole("button", { name: "機能を選択" }).click();
  await page.getByRole("button", { name: /画像生成/ }).click();
  await page.getByRole("textbox", { name: "メッセージ" }).fill("猫");
  await page.getByRole("button", { name: "送信" }).click();
  await page.getByRole("button", { name: "レシピを追加" }).click();

  const created = page.getByTestId("recipe-edit-card").last();
  await created
    .getByLabel("ファイルから読み込む")
    .setInputFiles(file({ ...recipe, name: "e2e-added" }));
  await expect(created.getByLabel("名前")).toHaveValue("e2e-added");
  await created.getByRole("button", { name: "保存" }).click();
  await expect(page.getByText("レシピ「e2e-added」を保存しました。")).toBeVisible();

  await page.getByRole("button", { name: "e2e-addedを編集" }).last().click();
  const edited = page.getByTestId("recipe-edit-card").last();
  await edited
    .getByLabel("ファイルで置き換える")
    .setInputFiles(file({ ...recipe, name: "ignored", promptTemplate: "置き換え後" }));
  await expect(edited.getByLabel("名前")).toHaveValue("e2e-added");
  await edited.getByRole("button", { name: "保存" }).click();
  await expect(edited.getByText("保存しました。")).toBeVisible();
  const stored = await (await request.get("/api/recipes/e2e-added")).json();
  expect(JSON.parse(stored.body).promptTemplate).toBe("置き換え後");
});

test("画像枠のあるカードを重ねても、ページ全体はスクロールしない", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  for (const count of [1, 2, 3]) {
    await page.getByRole("button", { name: "機能を選択" }).click();
    await page.getByRole("button", { name: /画像生成/ }).click();
    await page.getByRole("button", { name: "送信" }).click();
    await page.getByRole("button", { name: "e2e-ok", exact: true }).last().click();
    await expect(page.getByLabel("元の画像")).toHaveCount(count);
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight - document.documentElement.clientHeight,
    ),
  ).toBe(0);
});

test("一番下より上のカードは押せない", async ({ page }) => {
  await page.goto("/");
  for (let count = 0; count < 2; count += 1) {
    await page.getByRole("button", { name: "機能を選択" }).click();
    await page.getByRole("button", { name: /画像生成/ }).click();
    await page.getByRole("button", { name: "送信" }).click();
  }
  const cards = page.locator(".turn").filter({ hasText: "どのレシピを使いますか" });
  await expect(cards.first()).toHaveAttribute("inert", "");
  await expect(cards.first()).toHaveCSS("opacity", "0.55");
  await expect(cards.last()).not.toHaveAttribute("inert");
  await cards.last().getByRole("button", { name: "e2e-ok", exact: true }).click();
  await expect(cards.last()).toHaveAttribute("inert", "");
  await expect(page.getByLabel("元の画像")).toHaveCount(1);
});

test("新しいカードは、送るたびに画面内まで自動でスクロールする", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 500 });
  await page.goto("/");
  const gap = () =>
    page.locator(".log").evaluate((log) => log.scrollHeight - log.scrollTop - log.clientHeight);
  for (const text of ["一", "二", "三", "四"]) {
    await page.getByRole("textbox", { name: "メッセージ" }).fill(text);
    await page.getByRole("button", { name: "送信" }).click();
    await expect(page.locator(".msg.user").last()).toHaveText(text);
    await expect.poll(gap).toBeLessThan(2);
  }
  expect(await page.locator(".log").evaluate((log) => log.scrollHeight > log.clientHeight)).toBe(
    true,
  );
});
