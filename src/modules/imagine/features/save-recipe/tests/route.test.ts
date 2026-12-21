import { beforeEach, expect, mock, test } from "bun:test";
import { fromStored, toStored } from "@/modules/imagine/features/save-recipe/server/rules";

const rows = new Map<string, ReturnType<typeof toStored>>();
let saveCalls = 0;
mock.module("@/modules/imagine/features/list-recipes/server/persistence", () => ({
  listRecipeRows: async () => [...rows.values()],
  markRecipeInvalid: async () => {},
}));
mock.module("@/modules/imagine/features/get-recipe/server/persistence", () => ({
  findRecipeRow: async () => undefined,
}));
mock.module("@/modules/imagine/features/save-recipe/server/persistence", () => ({
  saveRecipe: async (input: unknown) => {
    saveCalls += 1;
    const row = toStored(input);
    rows.set(row.name, row);
    return row.name;
  },
}));
mock.module("void/env", () => ({ env: {} }));
mock.module("void/kv", () => ({ kv: {} }));

const { app } = await import("@/apps/api/app");

const recipe = (name: string, template = "x") => ({
  name,
  workflow: {
    nodes: [{ id: "a", type: "text_to_image", inputs: {} }],
    output: { node: "a", output: "image" },
  },
  promptTemplate: template,
  slots: [],
  ui: { fields: [] },
});

const put = (body: string, headers: Record<string, string> = {}) =>
  app.request("/api/recipes", {
    method: "PUT",
    headers: { "content-type": "application/json", ...headers },
    body,
  });

const putRecipe = (value: unknown) => put(JSON.stringify(value));

beforeEach(() => {
  rows.clear();
  saveCalls = 0;
});

test("正しい Recipe を登録すると、名前が返り、読み戻すと同じ内容になる", async () => {
  const res = await putRecipe(recipe("r1"));
  expect(res.status).toBe(200);
  expect((await res.json()) as { name: string }).toEqual({ name: "r1" });
  expect(fromStored(rows.get("r1")!)).toEqual(recipe("r1"));
});

test("同名で入れ直すと1件のまま、内容が新しい方になる", async () => {
  await putRecipe(recipe("r1", "古い"));
  const res = await putRecipe(recipe("r1", "新しい"));
  expect(res.status).toBe(200);
  expect(rows.size).toBe(1);
  expect(fromStored(rows.get("r1")!).promptTemplate).toBe("新しい");
});

const bad: [string, () => Promise<Response>][] = [
  ["壊れた JSON", () => put("{ not json")],
  ["空の本文", () => put("")],
  ["配列", () => putRecipe([])],
  ["null", () => putRecipe(null)],
  ["必須項目の欠落", () => putRecipe({ name: "r2" })],
  ["未知のキー", () => putRecipe({ ...recipe("r2"), extra: 1 })],
  [
    "未知のノード type",
    () =>
      putRecipe({
        ...recipe("r2"),
        workflow: {
          nodes: [{ id: "a", type: "shell", inputs: {} }],
          output: { node: "a", output: "image" },
        },
      }),
  ],
];

for (const [label, send] of bad) {
  test(`S3 ${label}は 400 で、保存されず、既存の Recipe は無傷`, async () => {
    await putRecipe(recipe("keep"));
    const before = structuredClone(rows.get("keep"));
    const callsBefore = saveCalls;
    const res = await send();
    expect(res.status).toBe(400);
    expect(saveCalls).toBe(callsBefore);
    expect(rows.size).toBe(1);
    expect(rows.get("keep")).toEqual(before);
  });
}

test("S3 スキーマ違反の 400 には、何が悪いかの issues が付く", async () => {
  const res = await putRecipe({ name: "r2" });
  const body = (await res.json()) as { issues?: string[] };
  expect(Array.isArray(body.issues)).toBe(true);
  expect(body.issues!.length).toBeGreaterThan(0);
});

const LIMIT = 256 * 1024;
const padded = (bytes: number) => {
  const make = (fill: string) => ({
    ...recipe("big"),
    workflow: {
      nodes: [{ id: "a", type: "text_to_image", inputs: { pad: fill } }],
      output: { node: "a", output: "image" },
    },
  });
  return JSON.stringify(make("a".repeat(bytes - JSON.stringify(make("")).length)));
};

test("S3 上限ちょうどの本文は受け付ける", async () => {
  const body = padded(LIMIT);
  expect(new TextEncoder().encode(body).length).toBe(LIMIT);
  const res = await put(body);
  expect(res.status).toBe(200);
});

test("S3 上限を1バイト超えると 413 で、保存されない", async () => {
  const body = padded(LIMIT + 1);
  const res = await put(body);
  expect(res.status).toBe(413);
  expect(saveCalls).toBe(0);
});

test("S3 content-length を偽って小さく申告しても、実際に大きければ 413", async () => {
  const res = await put(padded(LIMIT + 1), { "content-length": "100" });
  expect(res.status).toBe(413);
  expect(saveCalls).toBe(0);
});

test("S3 content-length が無くても、上限内なら受け付ける", async () => {
  const body = JSON.stringify(recipe("nolen"));
  const res = await app.request("/api/recipes", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode(body));
        c.close();
      },
    }),
    duplex: "half",
  } as RequestInit);
  expect(res.status).toBe(200);
});

test("S5 別名を同時に登録すると、両方残る", async () => {
  const results = await Promise.all([putRecipe(recipe("a")), putRecipe(recipe("b"))]);
  expect(results.map((r) => r.status)).toEqual([200, 200]);
  expect([...rows.keys()].sort()).toEqual(["a", "b"]);
});

test("S5 同名を同時に登録しても壊れず、どちらか一方の内容で1件になる", async () => {
  const results = await Promise.all([
    putRecipe(recipe("same", "one")),
    putRecipe(recipe("same", "two")),
  ]);
  expect(results.map((r) => r.status)).toEqual([200, 200]);
  expect(rows.size).toBe(1);
  expect(["one", "two"]).toContain(fromStored(rows.get("same")!).promptTemplate);
});
