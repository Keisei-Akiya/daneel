import { expect, test } from "bun:test";
import { parseRecipe, parseUi } from "../../../../src/shared/contracts/recipe";

const minimal = {
  name: "minimal",
  workflow: {
    nodes: [{ id: "gen", type: "text_to_image", inputs: { prompt: "a cat", steps: 4 } }],
    output: { node: "gen", output: "image" },
  },
  promptTemplate: "{{prompt}}",
  slots: [],
  ui: { fields: [{ kind: "text", name: "prompt", label: "Prompt" }] },
};

const withNodeType = (type: string) => ({
  ...minimal,
  workflow: {
    ...minimal.workflow,
    nodes: [{ id: "gen", type, inputs: {} }],
  },
});

test("1 ノードの text_to_image は受理される", () => {
  expect(parseRecipe(minimal).success).toBe(true);
});

test("許可リスト外のノードは拒否される", () => {
  expect(parseRecipe(withNodeType("run_python")).success).toBe(false);
  expect(parseRecipe(withNodeType("shell")).success).toBe(false);
});

test("コードを載せる余分なキーは拒否される", () => {
  expect(parseRecipe({ ...minimal, code: "print(1)" }).success).toBe(false);
});

test("存在しないノードを output にすると拒否される", () => {
  const bad = {
    ...minimal,
    workflow: { ...minimal.workflow, output: { node: "x", output: "image" } },
  };
  expect(parseRecipe(bad).success).toBe(false);
});

test("スロットの min が max を超えると拒否される", () => {
  const bad = { ...minimal, slots: [{ name: "refs", label: "Refs", min: 3, max: 1 }] };
  expect(parseRecipe(bad).success).toBe(false);
});

test("UI はスキーマ外の種別を拒否する", () => {
  expect(parseUi({ fields: [{ kind: "script", name: "a", label: "A" }] }).success).toBe(false);
  expect(parseUi({ fields: [{ kind: "text", name: "a", label: "A" }] }).success).toBe(true);
});
