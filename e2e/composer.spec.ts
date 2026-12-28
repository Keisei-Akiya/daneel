import { expect, test } from "@playwright/test";

test("Enter は改行し、Ctrl+Enter で送信する", async ({ page }) => {
  await page.goto("/");
  const prompt = page.getByRole("textbox", { name: "メッセージ" });
  await prompt.fill("一行目");
  await prompt.press("Enter");
  await prompt.pressSequentially("二行目");
  await expect(prompt).toHaveValue("一行目\n二行目");
  await prompt.press("Control+Enter");
  await expect(prompt).toHaveValue("");
  await expect(page.locator(".msg.user p")).toHaveText("一行目\n二行目", { useInnerText: true });
});

test("スレッド名を変えると、再読み込み後も履歴にその名前が出る", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: /スレッド名変更/ })).toHaveCount(0);
  const prompt = page.getByRole("textbox", { name: "メッセージ" });
  await prompt.fill("最初の依頼");
  await page.getByRole("button", { name: "送信" }).click();
  await expect(page.locator(".msg.user p")).toHaveText("最初の依頼");

  await page.getByRole("button", { name: "機能を選択" }).click();
  await page.getByRole("button", { name: /スレッド名変更/ }).click();
  await prompt.fill("旅行の相談");
  await page.getByRole("button", { name: "送信" }).click();
  await expect(page.getByText("スレッド名を「旅行の相談」に変更しました。")).toBeVisible();

  await page.reload();
  await page.goto("/history");
  await expect(page.locator(".history-item")).toHaveText("旅行の相談");
});
