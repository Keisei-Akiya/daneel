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
