import { expect, test } from "bun:test";
import {
  emptyForm,
  fromFile,
  toBody,
  toForm,
} from "@/modules/imagine/features/edit-recipe/client/form";

test("名前と説明は専用の欄に分け、保存時に戻す", () => {
  const models = [
    {
      repository: "Comfy-Org/Qwen-Image",
      revision: "a".repeat(40),
      path: "vae.safetensors",
      folder: "vae",
    },
  ];
  const form = toForm("r1", JSON.stringify({ name: "r1", description: "説明", models, ui: {} }));
  expect(form.description).toBe("説明");
  expect(JSON.parse(form.json)).toEqual({ models, ui: {} });
  expect(JSON.parse(toBody({ ...form, name: "r2" })!)).toEqual({
    name: "r2",
    description: "説明",
    models,
    ui: {},
  });
});

test("崩れた JSON は送らない。保存済みの崩れた本文はそのまま編集できる", () => {
  expect(toBody({ name: "r1", description: "", json: "{ x" })).toBeUndefined();
  expect(toForm("r1", "{ x").json).toBe("{ x");
});

test("ファイルでの置き換えは今の名前を保ち、新規登録はファイルの名前を使う", () => {
  const current = { name: "r1", description: "今の説明", json: "{}" };
  const file = JSON.stringify({ name: "other", promptTemplate: "p" });
  expect(fromFile(current, file, true)).toMatchObject({ name: "r1", description: "今の説明" });
  expect(fromFile(emptyForm(), file, false)?.name).toBe("other");
  expect(fromFile(current, "{ x", true)).toBeUndefined();
});
