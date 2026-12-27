import type { RecipeListItem } from "@/packages/contracts/recipe";
import { expect, test } from "bun:test";
import {
  initialState,
  createTransition,
} from "@/modules/thread/features/conversation/client/state";

const transition = createTransition({
  fieldDefaults: () => ({}),
  pluginById: (id) =>
    id === "image" || id === "research" ? { id, name: id, slash: `/${id}`, fields: [] } : null,
});

const ok = (name: string): RecipeListItem => ({
  name,
  validation: 1,
  slots: [],
  ui: { fields: [] },
});
const ng = (name: string): RecipeListItem => ({ name, validation: 0, error: "壊れている" });

const loaded = (...options: RecipeListItem[]) =>
  transition(initialState(), { type: "recipes-loaded", recipes: options });

test("初期状態では Recipe が未選択で一覧も空", () => {
  const state = initialState();
  expect(state.recipes).toEqual([]);
  expect(state.recipeName).toBeNull();
});

test("recipes-loaded は一覧を保持し、選択はしない", () => {
  const state = loaded(ok("a"), ng("b"));
  expect(state.recipes.map((r) => r.name)).toEqual(["a", "b"]);
  expect(state.recipeName).toBeNull();
});

test("OK の Recipe は選択できる", () => {
  const state = transition(loaded(ok("a")), { type: "select-recipe", name: "a" });
  expect(state.recipeName).toBe("a");
});

test("NG の Recipe は選択できず、状態が変わらない", () => {
  const before = loaded(ok("a"), ng("b"));
  expect(transition(before, { type: "select-recipe", name: "b" })).toBe(before);
});

test("存在しない Recipe は選択できない", () => {
  const before = loaded(ok("a"));
  expect(transition(before, { type: "select-recipe", name: "zzz" })).toBe(before);
});

test("Recipe を選ぶとプラグイン選択は外れる", () => {
  const withPlugin = transition(loaded(ok("a")), { type: "select-plugin", id: "image" });
  const state = transition(withPlugin, { type: "select-recipe", name: "a" });
  expect(state.pluginId).toBeNull();
  expect(state.recipeName).toBe("a");
});

test("プラグインを選ぶと Recipe 選択は外れる", () => {
  const withRecipe = transition(loaded(ok("a")), { type: "select-recipe", name: "a" });
  const state = transition(withRecipe, { type: "select-plugin", id: "research" });
  expect(state.recipeName).toBeNull();
  expect(state.pluginId).toBe("research");
});

test("deselect-recipe で選択を解除できる", () => {
  const selected = transition(loaded(ok("a")), { type: "select-recipe", name: "a" });
  expect(transition(selected, { type: "deselect-recipe" }).recipeName).toBeNull();
});

test("再取得で選択中の Recipe が NG になったら選択を外す", () => {
  const selected = transition(loaded(ok("a")), { type: "select-recipe", name: "a" });
  const state = transition(selected, { type: "recipes-loaded", recipes: [ng("a")] });
  expect(state.recipeName).toBeNull();
  expect(state.recipes[0]?.validation).toBe(0);
});

test("再取得で選択中の Recipe が消えたら選択を外す", () => {
  const selected = transition(loaded(ok("a")), { type: "select-recipe", name: "a" });
  expect(transition(selected, { type: "recipes-loaded", recipes: [] }).recipeName).toBeNull();
});

test("再取得しても OK のままなら選択は維持される", () => {
  const selected = transition(loaded(ok("a")), { type: "select-recipe", name: "a" });
  const state = transition(selected, { type: "recipes-loaded", recipes: [ok("a"), ok("b")] });
  expect(state.recipeName).toBe("a");
});

test("送信すると選択は解除され、一覧は残る", () => {
  const selected = transition(loaded(ok("a")), { type: "select-recipe", name: "a" });
  const state = transition(selected, { type: "send", text: "猫", threadId: "thread-1" });
  expect(state.recipeName).toBeNull();
  expect(state.recipes).toHaveLength(1);
  expect(state.activeId).toBe("thread-1");
});

test("新しいチャットでは選択が外れ、一覧は残る", () => {
  const selected = transition(loaded(ok("a")), { type: "select-recipe", name: "a" });
  const state = transition(selected, { type: "new-chat" });
  expect(state.recipeName).toBeNull();
  expect(state.recipes).toHaveLength(1);
});

test("スレッドを離れると空の画面に戻り、下書きと履歴は残る", () => {
  const sent = transition(initialState(), { type: "send", text: "猫", threadId: "thread-1" });
  const typed = transition(sent, { type: "query", value: "下書き", suggestOpen: false });
  const left = transition(typed, { type: "leave-thread" });
  expect(left.activeId).toBeNull();
  expect(left.query).toBe("下書き");
  expect(left.drafts).toEqual(sent.drafts);
});
