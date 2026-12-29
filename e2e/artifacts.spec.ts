import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const image = readFileSync("apps/modal/tests/fixtures/image_1.png");

test("削除は確認してから実行し、一覧から消える", async ({ page }) => {
  const deleted: string[] = [];
  await page.route("**/api/results", (route) =>
    route.fulfill({ json: { artifacts: [{ jobId: "a", imageUrl: "/e2e.png" }], next: null } }),
  );
  await page.route("**/api/results/a", (route) => {
    deleted.push(route.request().method());
    return route.fulfill({ status: 204 });
  });
  await page.route("**/e2e.png", (route) =>
    route.fulfill({ body: image, contentType: "image/png" }),
  );
  await page.goto("/artifacts");
  await page.getByRole("button", { name: "拡大する" }).click();
  const dialog = page.getByRole("dialog", { name: "アーティファクトの拡大" });
  await dialog.getByRole("button", { name: "削除", exact: true }).click();
  await dialog.getByRole("button", { name: "キャンセル" }).click();
  expect(deleted).toEqual([]);
  await dialog.getByRole("button", { name: "削除", exact: true }).click();
  await dialog.getByRole("button", { name: "削除する" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("アーティファクトはまだありません")).toBeVisible();
  expect(deleted).toEqual(["DELETE"]);
});

test("下のボタンで専用画面へ移り、サムネイルを拡大してホームへ戻る", async ({ page }) => {
  await page.route("**/api/results", (route) =>
    route.fulfill({ json: { artifacts: [{ jobId: "a", imageUrl: "/e2e.png" }], next: null } }),
  );
  await page.route("**/e2e.png", (route) =>
    route.fulfill({ body: image, contentType: "image/png" }),
  );
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "画面の切り替え" });
  await expect(nav).toHaveText("");
  const composer = (await page.getByRole("textbox", { name: "メッセージ" }).boundingBox())!;
  expect(composer.y + composer.height).toBeLessThanOrEqual((await nav.boundingBox())!.y);
  await nav.getByRole("button", { name: "アーティファクト" }).click();
  await expect(page).toHaveURL(/\/artifacts$/);
  await page.getByRole("button", { name: "拡大する" }).click();
  const dialog = page.getByRole("dialog", { name: "アーティファクトの拡大" });
  await expect(dialog.getByRole("img", { name: "拡大した生成結果" })).toBeVisible();
  await dialog.getByRole("button", { name: "閉じる" }).click();
  await expect(dialog).toBeHidden();
  await nav.getByRole("button", { name: "ホーム" }).click();
  await expect(page).toHaveURL(/:3000\/$/);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight - document.documentElement.clientHeight,
    ),
  ).toBe(0);
});

test("最初は15件だけ取り、下までスクロールしたら続きを取る", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 500 });
  const item = (i: number) => ({ jobId: `job-${i}`, imageUrl: "/e2e.png" });
  const requested: string[] = [];
  await page.route("**/api/results**", (route) => {
    const before = new URL(route.request().url()).searchParams.get("before") ?? "";
    requested.push(before);
    return route.fulfill({
      json: before
        ? { artifacts: [item(15), item(16)], next: null }
        : { artifacts: Array.from({ length: 15 }, (_, i) => item(i)), next: "cursor" },
    });
  });
  await page.route("**/e2e.png", (route) =>
    route.fulfill({ body: image, contentType: "image/png" }),
  );
  await page.goto("/artifacts");
  const thumbnails = page.getByRole("button", { name: "拡大する" });
  await expect(thumbnails).toHaveCount(15);
  await page.waitForTimeout(500);
  expect(requested).toEqual([""]);
  await thumbnails.last().scrollIntoViewIfNeeded();
  await page.locator(".artifacts").evaluate((element) => element.scrollTo(0, element.scrollHeight));
  await expect(thumbnails).toHaveCount(17);
  expect(requested).toEqual(["", "cursor"]);
});
