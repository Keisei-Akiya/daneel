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
    id === "image" || id === "research" || id === "profile" || id === "rename"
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
  expect(kinds(state)).toEqual(["user", "profile-menu"]);
  expect(state.drafts["thread-1"]?.[1]).toEqual({ role: "assistant", kind: "profile-menu" });
});

test("プロファイルは開き直すと新しいカードから操作し、前のカードは残る", () => {
  const picked = transition(initialState(), { type: "select-plugin", id: "profile" });
  const sent = transition(picked, { type: "send", text: "", threadId: "thread-1" });
  const categories = [{ id: "cat-1", name: "仕事" }];
  const categorized = transition(sent, {
    type: "profile-categories-loaded",
    threadId: "thread-1",
    index: 1,
    categories,
  });
  const listed = transition(categorized, {
    type: "profile-list-loaded",
    threadId: "thread-1",
    index: 2,
    categoryId: "cat-1",
    categoryName: "仕事",
    profiles: [
      {
        id: "p-1",
        name: "プロフィール",
        description: "説明",
        mediaType: "image/png",
        createdAt: "now",
      },
    ],
  });
  expect(transition(listed, { type: "profile-create-requested", index: 1 })).toBe(listed);
  const reopened = transition(transition(listed, { type: "select-plugin", id: "profile" }), {
    type: "send",
    text: "",
    threadId: "thread-1",
  });
  const creating = transition(reopened, { type: "profile-create-requested", index: 5 });
  const created = transition(creating, {
    type: "profile-created",
    threadId: "thread-1",
    index: 6,
    profile: {
      id: "p-2",
      name: "新規",
      description: "説明",
      mediaType: "image/png",
      createdAt: "now",
    },
  });
  expect(kinds(created)).toEqual([
    "user",
    "profile-menu",
    "profile-categories",
    "profile-list",
    "user",
    "profile-menu",
    "profile-upload",
    "profile-created",
  ]);
  expect(created.drafts["thread-1"]?.[1]).toBe(sent.drafts["thread-1"]?.[1]);
  expect(created.drafts["thread-1"]?.[2]).toEqual({
    role: "assistant",
    kind: "profile-categories",
    categories,
  });
  expect(created.drafts["thread-1"]?.[3]).toMatchObject({
    role: "assistant",
    kind: "profile-list",
    categoryName: "仕事",
  });
  expect(created.drafts["thread-1"]?.[6]).toEqual({ role: "assistant", kind: "profile-upload" });
  expect(created.drafts["thread-1"]?.[7]).toMatchObject({
    role: "assistant",
    kind: "profile-created",
    profile: { id: "p-2" },
  });
});
test("アーティファクト選択は最新のプロファイル作成カードだけを更新する", () => {
  const state = transition(initialState(), {
    type: "profile-from-artifact",
    threadId: "thread-1",
    imageUrl: "/image.png",
  });
  expect(state.drafts["thread-1"]).toEqual([
    { role: "user", text: "プロファイルを作成", pluginId: null },
    { role: "assistant", kind: "profile-upload", artifactImageUrl: "/image.png" },
  ]);
  const edited = transition(
    { ...state, activeId: "thread-1" },
    {
      type: "profile-artifact-selected",
      index: 1,
      imageUrl: "/second.png",
    },
  );
  expect(edited.drafts["thread-1"]?.[1]).toMatchObject({ artifactImageUrl: "/second.png" });
  expect(
    transition(edited, { type: "profile-artifact-selected", index: 0, imageUrl: "/ignored.png" }),
  ).toBe(edited);
  expect(transition(edited, { type: "profile-artifact-selected", index: 1 })).toMatchObject({
    drafts: { "thread-1": [{}, { artifactImageUrl: undefined }] },
  });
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

test("プロファイルの画像を選ぶと、そのカードの枠に入り、先に入れた画像は残る", () => {
  const before = transition(requested(ok("合成")), {
    type: "choose-recipe",
    index: 1,
    recipeName: "合成",
  });
  const file = new File(["x"], "a.png", { type: "image/png" });
  const pick = {
    index: 2,
    slot: "image_2",
    images: { image_1: { kind: "device" as const, file } },
  };
  const after = transition(before, {
    type: "profile-picked",
    threadId: "thread-1",
    pick,
    profileId: "p-1",
  });
  expect(kinds(after)).toEqual(kinds(before));
  expect(after.drafts["thread-1"]?.[2]).toEqual({
    role: "assistant",
    kind: "recipe-run",
    recipeName: "合成",
    text: "猫",
    images: {
      image_1: { kind: "device", file },
      image_2: { kind: "profile", url: "/api/profiles/p-1/image" },
    },
  });
});

test("再読み込みでは端末の画像を落とし、プロファイルの画像を残す", () => {
  const drafts = {
    t: [
      {
        role: "assistant",
        kind: "recipe-run",
        recipeName: "合成",
        text: "",
        images: {
          image_1: { kind: "device", file: {} },
          image_2: { kind: "profile", url: "/api/profiles/p-1/image" },
        },
      },
    ] as unknown as Message[],
  };
  expect(upgradeDrafts(drafts).t?.[0]).toMatchObject({
    images: { image_2: { kind: "profile" } },
  });
  expect(upgradeDrafts(drafts).t?.[0]).not.toHaveProperty("images.image_1");
});

test("スレッド名を変えると、名前と会話の記録が残り、新しいチャットへ移っても消えない", () => {
  const before = requested(ok("合成"));
  const picked = transition(before, { type: "select-plugin", id: "rename" });
  const renamed = transition(picked, { type: "send", text: " 猫の\n絵 ", threadId: "unused" });
  expect(renamed.titles).toEqual({ "thread-1": "猫の 絵" });
  expect(renamed.drafts["thread-1"]?.at(-1)).toMatchObject({
    text: "スレッド名を「猫の 絵」に変更しました。",
  });
  expect(transition(renamed, { type: "new-chat" }).titles).toEqual(renamed.titles);
});

test("開いているスレッドが無いと、名前の変更は何もしない", () => {
  const picked = transition(initialState(), { type: "select-plugin", id: "rename" });
  expect(transition(picked, { type: "send", text: "名前", threadId: "thread-1" })).toBe(picked);
});

test("削除確認を会話の下に追加し、削除後の一覧だけを更新する", () => {
  const before = requested(ok("合成"));
  const editing = transition(before, { type: "edit-recipe", index: 1, recipeName: "合成" });
  const confirming = transition(editing, {
    type: "request-recipe-delete",
    index: 2,
    recipeName: "合成",
  });
  expect(kinds(confirming)).toEqual([
    "user",
    "recipe-choice",
    "recipe-edit",
    "recipe-delete-confirm",
  ]);
  expect(confirming.drafts["thread-1"]?.[2]).toBe(editing.drafts["thread-1"]?.[2]);

  const deleted = transition(
    { ...confirming, recipes: [] },
    { type: "recipe-deleted", threadId: "thread-1", index: 3, recipeName: "合成" },
  );
  expect(kinds(deleted)).toEqual([
    "user",
    "recipe-choice",
    "recipe-edit",
    "recipe-delete-confirm",
    "recipe-deleted",
    "recipe-choice",
  ]);
  expect(deleted.recipes).toEqual([]);
  expect(deleted.drafts["thread-1"]?.[4]).toMatchObject({ recipeName: "合成", text: "猫" });
});

test("レシピを編集して保存すると、前のカードを残して保存の記録と一覧を追加する", () => {
  const before = requested(ok("合成"));
  const editing = transition(before, { type: "edit-recipe", index: 1, recipeName: "合成" });
  expect(kinds(editing)).toEqual(["user", "recipe-choice", "recipe-edit"]);
  const saved = transition(editing, {
    type: "recipe-saved",
    threadId: "thread-1",
    index: 2,
    recipeName: "合成2",
  });
  expect(kinds(saved)).toEqual([
    "user",
    "recipe-choice",
    "recipe-edit",
    "recipe-saved",
    "recipe-choice",
  ]);
  expect(saved.drafts["thread-1"]?.at(-1)).toMatchObject({ text: "猫" });
});
