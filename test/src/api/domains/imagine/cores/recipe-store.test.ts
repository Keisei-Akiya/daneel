import { expect, test } from "bun:test";
import { fromStored, toStored } from "../../../../../../src/api/domains/imagine/cores/recipe-store";

const valid = {
  name: "r",
  workflow: {
    nodes: [{ id: "a", type: "text_to_image", inputs: {} }],
    output: { node: "a", output: "image" },
  },
  promptTemplate: "x",
  slots: [],
  ui: { fields: [] },
};

test("検証を通った Recipe だけ保存形になり、往復で一致する", () => {
  expect(fromStored(toStored(valid))).toEqual(valid);
});

test("検証に失敗した Recipe は保存形にならない", () => {
  expect(() => toStored({ ...valid, extra: 1 })).toThrow();
  expect(() =>
    toStored({
      ...valid,
      workflow: { ...valid.workflow, nodes: [{ id: "a", type: "shell", inputs: {} }] },
    }),
  ).toThrow();
});
