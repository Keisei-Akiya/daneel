import { expect, test } from "bun:test";
import { categoryFields } from "@/modules/profile/features/manage-profiles/client/category-fields";

test("未分類は分類値を送らない", () => {
  expect(categoryFields("uncategorized", "ignored")).toEqual({});
});

test("既存分類は categoryId だけを送る", () => {
  expect(categoryFields("category:category-1", "ignored")).toEqual({ categoryId: "category-1" });
});

test("新規分類名は trim して categoryName だけを送る", () => {
  expect(categoryFields("new", "  仕事  ")).toEqual({ categoryName: "仕事" });
  expect(categoryFields("new", "   ")).toBeNull();
});

test("空の分類 id は送信値にしない", () => {
  expect(categoryFields("category:", "ignored")).toBeNull();
});
