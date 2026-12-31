import { expect, test } from "bun:test";
import { parseRecipe, parseUi } from "@/packages/contracts/recipe";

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

test("モデル宣言は許可された提供元、SHA、相対safetensorsパス、フォルダに限る", () => {
  const model = {
    repository: "Comfy-Org/Qwen-Image",
    revision: "1f12b17be14c89b026c51a91d67c32f84bb047bc",
    path: "split_files/vae/qwen_image_vae.safetensors",
    folder: "vae",
  };
  expect(parseRecipe({ ...minimal, models: [model] }).success).toBe(true);
  const lora = { ...model, repository: "lrzjason/QwenEdit-Anything2Real_Alpha" };
  expect(parseRecipe({ ...minimal, models: [lora] }).success).toBe(true);
  for (const repository of [
    "stabilityai/stable-diffusion-xl-base-1.0",
    "xinsir/controlnet-openpose-sdxl-1.0",
    "h94/IP-Adapter",
  ]) {
    expect(parseRecipe({ ...minimal, models: [{ ...model, repository }] }).success).toBe(true);
  }
  expect(parseRecipe(withNodeType("comfy_workflow")).success).toBe(false);
  expect(parseRecipe({ ...withNodeType("comfy_workflow"), models: [model] }).success).toBe(true);
  for (const invalid of [
    { ...model, repository: "unknown/model" },
    { ...model, repository: "stabilityai/other-model" },
    { ...model, repository: "stabilityai/stable-diffusion-xl-base-1.0-extra" },
    { ...model, repository: "xinsir/controlnet-openpose-sdxl-1.0-fork" },
    { ...model, repository: "h94/IP-Adapter-Plus" },
    { ...model, repository: "untrusted/IP-Adapter" },
    { ...model, revision: "main" },
    { ...model, path: "../weights.safetensors" },
    { ...model, path: "/weights.safetensors" },
    { ...model, path: "weights.bin" },
    { ...model, folder: "custom" },
  ]) {
    expect(parseRecipe({ ...minimal, models: [invalid] }).success).toBe(false);
  }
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
