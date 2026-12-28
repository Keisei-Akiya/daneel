import { expect, test } from "bun:test";
import { toBody, toForm } from "@/modules/imagine/features/edit-recipe/client/form";

test("名前と説明は専用の欄に分け、保存時に戻す", () => {
  const form = toForm("r1", JSON.stringify({ name: "r1", description: "説明", ui: {} }));
  expect(form.description).toBe("説明");
  expect(JSON.parse(form.json)).toEqual({ ui: {} });
  expect(JSON.parse(toBody({ ...form, name: "r2" })!)).toEqual({
    name: "r2",
    description: "説明",
    ui: {},
  });
});

test("崩れた JSON は送らない。保存済みの崩れた本文はそのまま編集できる", () => {
  expect(toBody({ name: "r1", description: "", json: "{ x" })).toBeUndefined();
  expect(toForm("r1", "{ x").json).toBe("{ x");
});
