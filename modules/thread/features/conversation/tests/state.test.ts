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

const requested = (...options: RecipeListItem[]) => {
  const picked = transition(loaded(...options), { type: "select-plugin", id: "image" });
  return transition(picked, { type: "send", text: "猫", threadId: "thread-1" });
};
const kinds = (state: ReturnType<typeof initialState>) =>
  (state.drafts["thread-1"] ?? []).map((message) =>
    message.role === "assistant" ? message.kind : "user",
  );

test("画像生成を送るとレシピを選ぶカードが出る", () => {
  const state = requested(ok("a"));
  expect(kinds(state)).toEqual(["user", "recipe-choice"]);
  expect(state.pluginId).toBeNull();
});

test("レシピを選ぶと、そのレシピのカードが続けて出る", () => {
  const state = transition(requested(ok("a")), {
    type: "choose-recipe",
    index: 1,
    recipeName: "a",
  });
  expect(kinds(state)).toEqual(["user", "recipe-choice", "recipe-run"]);
  expect(state.drafts["thread-1"]?.[2]).toMatchObject({ recipeName: "a", text: "猫" });
});

test("使えないレシピは選んでも何も起きない", () => {
  const before = requested(ng("b"));
  expect(transition(before, { type: "choose-recipe", index: 1, recipeName: "b" })).toBe(before);
});

test("生成を始めると、そのカードに Job が残る", () => {
  const chosen = transition(requested(ok("a")), {
    type: "choose-recipe",
    index: 1,
    recipeName: "a",
  });
  const state = transition(chosen, {
    type: "job-started",
    threadId: "thread-1",
    index: 2,
    jobId: "job-1",
  });
  expect(state.drafts["thread-1"]?.[2]).toMatchObject({ jobId: "job-1" });
});

test("スレッドを離れると空の画面に戻り、下書きと履歴は残る", () => {
  const sent = transition(initialState(), { type: "send", text: "猫", threadId: "thread-1" });
  const typed = transition(sent, { type: "query", value: "下書き", suggestOpen: false });
  const left = transition(typed, { type: "leave-thread" });
  expect(left.activeId).toBeNull();
  expect(left.query).toBe("下書き");
  expect(left.drafts).toEqual(sent.drafts);
});
