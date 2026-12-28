import { beforeEach, expect, mock, test } from "bun:test";
import type { Recipe } from "@/packages/contracts/recipe";

const rows = new Map<string, string>();
mock.module("@/modules/imagine/features/edit-recipe/server/persistence", () => ({
  findEditableRecipe: async (name: string) => {
    const body = rows.get(name);
    return body === undefined ? undefined : { name, body };
  },
  insertRecipe: async (recipe: Recipe) => {
    rows.set(recipe.name, JSON.stringify(recipe));
  },
  replaceRecipe: async (currentName: string, recipe: Recipe) => {
    rows.delete(currentName);
    rows.set(recipe.name, JSON.stringify(recipe));
  },
}));
mock.module("cloudflare:workers", () => ({ env: {} }));

const { editRecipeRoutes } = await import("@/modules/imagine/features/edit-recipe/server/route");

const recipe = (name: string) => ({
  name,
  description: "説明",
  workflow: {
    nodes: [{ id: "a", type: "text_to_image", inputs: {} }],
    output: { node: "a", output: "image" },
  },
  promptTemplate: "x",
  slots: [],
  ui: { fields: [] },
});
const put = (name: string, body: string) =>
  editRecipeRoutes.request(`/recipes/${name}`, { method: "PUT", body });

beforeEach(() => {
  rows.clear();
  rows.set("r1", JSON.stringify(recipe("r1")));
  rows.set("r2", JSON.stringify(recipe("r2")));
});

test("名前を変えると古い名前は残らない", async () => {
  expect((await put("r1", JSON.stringify(recipe("r3")))).status).toBe(200);
  expect([...rows.keys()].sort()).toEqual(["r2", "r3"]);
});

test("他と同じ名前、崩れた JSON、無いレシピは何も変えない", async () => {
  const before = [...rows];
  expect((await put("r1", JSON.stringify(recipe("r2")))).status).toBe(409);
  expect((await put("r1", "{ x")).status).toBe(400);
  expect((await put("none", JSON.stringify(recipe("none")))).status).toBe(404);
  expect([...rows]).toEqual(before);
});

test("新規登録は追加し、同じ名前は上書きしない", async () => {
  const post = (body: unknown) =>
    editRecipeRoutes.request("/recipes", { method: "POST", body: JSON.stringify(body) });
  expect((await post(recipe("r3"))).status).toBe(201);
  const before = rows.get("r1");
  expect((await post({ ...recipe("r1"), promptTemplate: "y" })).status).toBe(409);
  expect(rows.get("r1")).toBe(before!);
});
