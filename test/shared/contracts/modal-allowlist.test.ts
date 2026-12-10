import { expect, test } from "bun:test";
import { NODE_TYPES } from "../../../src/shared/contracts/recipe";

test("modal の許可リストは Recipe の NODE_TYPES と一致する", async () => {
  const src = await Bun.file("src/modal/app/domains/recipe/core/planning.py").text();
  const match = src.match(/ALLOWED_NODE_TYPES = \(([^)]*)\)/);
  const py = [...(match?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  expect(py).toEqual([...NODE_TYPES]);
});
