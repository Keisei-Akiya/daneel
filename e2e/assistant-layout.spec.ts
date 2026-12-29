import { expect, test } from "@playwright/test";

test("AI の出力は枠なしで会話欄の幅いっぱいに出て、入力は楕円の囲みのまま", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "機能を選択" }).click();
  await page.getByRole("button", { name: /プロファイル/ }).click();
  await page.getByRole("textbox", { name: "メッセージ" }).fill("一覧");
  await page.getByRole("button", { name: "送信" }).click();

  const card = page.getByTestId("profile-menu-card");
  await expect(card).toHaveCSS("border-top-width", "0px");
  await expect(card).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  expect((await card.boundingBox())?.width).toBe(
    (await page.locator(".log-inner").boundingBox())?.width,
  );
  await expect(page.locator(".msg.user")).toHaveCSS("border-top-left-radius", "16px");
});
