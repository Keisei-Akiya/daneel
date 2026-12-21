import { beforeEach, expect, mock, test } from "bun:test";

type Row = { name: string; body: string; validation: number };

const rows = new Map<string, Row>();
const invalidated: string[] = [];

mock.module("@/modules/imagine/features/save-recipe/server/persistence", () => ({
  saveRecipe: async (input: { name: string }) => {
    rows.set(input.name, { name: input.name, body: JSON.stringify(input), validation: 1 });
    return input.name;
  },
}));
mock.module("@/modules/imagine/features/get-recipe/server/persistence", () => ({
  findRecipeRow: async (name: string) => rows.get(name),
}));
mock.module("@/modules/imagine/features/list-recipes/server/persistence", () => ({
  listRecipeRows: async () => [...rows.values()],
  markRecipeInvalid: async (name: string) => {
    invalidated.push(name);
    const row = rows.get(name);
    if (row) rows.set(name, { ...row, validation: 0 });
  },
}));
mock.module("void/env", () => ({ env: {} }));
mock.module("void/kv", () => ({ kv: {} }));

const { app } = await import("@/apps/api/app");

const recipe = (name: string, slots: unknown[] = [], fields: unknown[] = []) => ({
  name,
  workflow: {
    nodes: [{ id: "a", type: "text_to_image", inputs: {} }],
    output: { node: "a", output: "image" },
  },
  promptTemplate: "x",
  slots,
  ui: { fields },
});

const seed = (value: unknown, validation = 1) => {
  const name = (value as { name: string }).name;
  rows.set(name, { name, body: JSON.stringify(value), validation });
};

const list = async () => {
  const res = await app.request("/api/recipes");
  return { status: res.status, body: (await res.json()) as { recipes: any[] } };
};

beforeEach(() => {
  rows.clear();
  invalidated.length = 0;
});

test("Recipe が 0 件なら、空の配列を返す", async () => {
  expect(await list()).toEqual({ status: 200, body: { recipes: [] } });
});

test("登録済みの Recipe は、名前・スロット・ui つきで validation=1 として返る", async () => {
  const slot = { name: "ref", label: "参照画像", min: 1, max: 2 };
  const field = { kind: "text", name: "mood", label: "雰囲気" };
  seed(recipe("portrait", [slot], [field]));
  const { status, body } = await list();
  expect(status).toBe(200);
  expect(body.recipes).toEqual([
    { name: "portrait", validation: 1, slots: [slot], ui: { fields: [field] } },
  ]);
});

test("一覧は名前順で、複数件がすべて返る", async () => {
  seed(recipe("b"));
  seed(recipe("c"));
  seed(recipe("a"));
  const { body } = await list();
  expect(body.recipes.map((r) => r.name)).toEqual(["a", "b", "c"]);
});

test("一覧の応答に、ワークフローと promptTemplate は含まれない", async () => {
  seed(recipe("a"));
  const { body } = await list();
  expect(Object.keys(body.recipes[0]).sort()).toEqual(["name", "slots", "ui", "validation"]);
});

test("保存データが壊れた行は validation=0 と理由つきで返り、他の行は通常どおり返る", async () => {
  seed(recipe("good"));
  rows.set("broken", { name: "broken", body: JSON.stringify({ name: "broken" }), validation: 1 });
  const { status, body } = await list();
  expect(status).toBe(200);
  expect(body.recipes[0]).toMatchObject({ name: "broken", validation: 0 });
  expect(typeof body.recipes[0].error).toBe("string");
  expect(body.recipes[0].error.length).toBeGreaterThan(0);
  expect(body.recipes[1]).toMatchObject({ name: "good", validation: 1 });
});

test("JSON として読めない保存データも、一覧は落ちず validation=0 で返る", async () => {
  rows.set("garbled", { name: "garbled", body: "{ not json", validation: 1 });
  const { status, body } = await list();
  expect(status).toBe(200);
  expect(body.recipes).toMatchObject([{ name: "garbled", validation: 0 }]);
});

test("再検証で壊れていた行は、D1 の validation を 0 に更新する", async () => {
  rows.set("broken", { name: "broken", body: "{}", validation: 1 });
  await list();
  expect(invalidated).toEqual(["broken"]);
  expect(rows.get("broken")!.validation).toBe(0);
});

test("再検証で問題がない行と、すでに validation=0 の行は、書き込みが走らない", async () => {
  seed(recipe("good"));
  rows.set("known", { name: "known", body: "{}", validation: 0 });
  const { body } = await list();
  expect(invalidated).toEqual([]);
  expect(body.recipes.find((r) => r.name === "known")).toMatchObject({ validation: 0 });
});

test("validation=0 の行を、同名で正しく登録し直すと、validation=1 の通常項目に戻る", async () => {
  rows.set("fix", { name: "fix", body: "{}", validation: 0 });
  const put = await app.request("/api/recipes", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(recipe("fix")),
  });
  expect(put.status).toBe(200);
  const { body } = await list();
  expect(body.recipes).toMatchObject([{ name: "fix", validation: 1 }]);
});
