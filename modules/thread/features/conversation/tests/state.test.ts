import type { RecipeListItem } from "@/packages/contracts/recipe";
import { expect, test } from "bun:test";
import type { Message } from "@/modules/thread/domain";
import { upgradeDrafts } from "@/modules/thread/features/conversation/client/draft-storage";
import {
  initialState,
  createTransition,
} from "@/modules/thread/features/conversation/client/state";

const transition = createTransition({
  fieldDefaults: () => ({}),
  pluginById: (id) =>
    id === "image" || id === "research" || id === "profile"
      ? { id, name: id, slash: `/${id}`, fields: [] }
      : null,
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

test("プロファイルを送ると会話にカードを保存する", () => {
  const picked = transition(initialState(), { type: "select-plugin", id: "profile" });
  const state = transition(picked, { type: "send", text: "", threadId: "thread-1" });
  expect(kinds(state)).toEqual(["user", "profile"]);
  expect(state.drafts["thread-1"]?.[1]).toEqual({ role: "assistant", kind: "profile", text: "" });
});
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

test("生成を始めると、入力カードはそのままで生成カードが直後に増える", () => {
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
  expect(kinds(state)).toEqual(["user", "recipe-choice", "recipe-run", "recipe-job"]);
  expect(state.drafts["thread-1"]?.[2]).toBe(chosen.drafts["thread-1"]?.[2]);
  expect(state.drafts["thread-1"]?.[3]).toMatchObject({ recipeName: "a", jobId: "job-1" });
});

test("保存済みの生成中カードは、入力カードと生成カードに分かれる", () => {
  const saved = { role: "assistant", kind: "recipe-run", recipeName: "a", text: "猫" } as const;
  expect(upgradeDrafts({ t: [{ ...saved, jobId: "job-1" } as Message] })).toEqual({
    t: [saved, { role: "assistant", kind: "recipe-job", recipeName: "a", jobId: "job-1" }],
  });
});

test("スレッドを離れると空の画面に戻り、下書きと履歴は残る", () => {
  const sent = transition(initialState(), { type: "send", text: "猫", threadId: "thread-1" });
  const typed = transition(sent, { type: "query", value: "下書き", suggestOpen: false });
  const left = transition(typed, { type: "leave-thread" });
  expect(left.activeId).toBeNull();
  expect(left.query).toBe("下書き");
  expect(left.drafts).toEqual(sent.drafts);
});
