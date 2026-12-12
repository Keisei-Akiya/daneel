import { expect, test } from "@playwright/test";

const recipe = (name: string) => ({
  name,
  workflow: {
    nodes: [{ id: "a", type: "text_to_image", inputs: {} }],
    output: { node: "a", output: "image" },
  },
  promptTemplate: "x",
  slots: [],
  ui: { fields: [] },
});

test.beforeAll(async ({ request }) => {
  await request.get("/");
  const res = await request.put("/api/recipes", { data: recipe("e2e-ok") });
  expect(res.status()).toBe(200);
});

test("ARTIFACT_TOKEN 未設定時は artifact の GET/HEAD/PUT を拒否する", async ({ request }) => {
  const headers = { authorization: "Bearer any-token" };
  const responses = await Promise.all([
    request.get("/api/artifacts/e2e/nonexistent", { headers }),
    request.head("/api/artifacts/e2e/nonexistent", { headers }),
    request.put("/api/artifacts/e2e/upload", {
      headers: { ...headers, "content-type": "image/png" },
      data: "x",
    }),
  ]);
  expect(responses.map((response) => response.status())).toEqual([401, 401, 401]);
});
test("登録した Recipe が入力窓のセレクタに出て、選べる", async ({ page }) => {
  await page.goto("/");
  const select = page.getByLabel("Recipe");
  await expect(select.locator("option", { hasText: "e2e-ok" })).toBeEnabled();
  await select.selectOption("e2e-ok");
  await expect(select).toHaveValue("e2e-ok");
});

test("Recipe なしを選ぶと選択が外れる", async ({ page }) => {
  await page.goto("/");
  const select = page.getByLabel("Recipe");
  await expect(select.locator("option", { hasText: "e2e-ok" })).toBeEnabled();
  await select.selectOption("e2e-ok");
  await select.selectOption("");
  await expect(select).toHaveValue("");
});

test("一覧 API は登録した Recipe を validation=1 で返す", async ({ request }) => {
  const res = await request.get("/api/recipes");
  const json = (await res.json()) as { recipes: { name: string; validation: number }[] };
  expect(json.recipes.find((r) => r.name === "e2e-ok")?.validation).toBe(1);
});
