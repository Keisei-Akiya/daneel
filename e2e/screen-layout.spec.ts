import { expect, test } from "@playwright/test";

test("ドロワーを Escape で閉じるとメニューボタンへフォーカスが戻る", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", /light|dark/);
  const menu = page.getByRole("button", { name: "メニューを開く" });
  await menu.click();
  await expect(page.getByRole("button", { name: "新しいチャット" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(menu).toBeFocused();
});

test("設定で選んだテーマをリロード後も復元する", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/settings");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-theme", "light");
  const dark = page.getByRole("radio", { name: "Solarized Dark" });
  await dark.check();
  await expect(root).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(root).toHaveAttribute("data-theme", "dark");
  await expect(dark).toBeChecked();
});
