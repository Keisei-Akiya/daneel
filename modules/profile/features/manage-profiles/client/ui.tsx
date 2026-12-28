import { createSignal, Show } from "solid-js";
import { ProfileList } from "./profile-list";
import { UploadProfile } from "./upload-form";
import { listCategories } from "./api";

export function ProfileCard() {
  const [screen, setScreen] = createSignal<"choose" | "categories" | "profiles" | "create">(
    "choose",
  );
  const [categoryId, setCategoryId] = createSignal<string | undefined>();
  const [categories, setCategories] = createSignal<{ id: string; name: string }[]>([]);
  const loadCategories = async () => setCategories(await listCategories());
  const showCategories = async () => {
    await loadCategories();
    setScreen("categories");
  };
  return (
    <div class="plugin-result">
      <Show when={screen() === "choose"}>
        <div class="result-head">プロファイル</div>
        <div class="recipe-choices">
          <button type="button" class="recipe-choice" onClick={showCategories}>
            一覧を見る
          </button>
          <button type="button" class="recipe-choice" onClick={() => setScreen("create")}>
            作成する
          </button>
        </div>
      </Show>
      <Show when={screen() === "categories"}>
        <div class="result-head">分類を選択</div>
        <div class="recipe-choices">
          <button
            type="button"
            class="recipe-choice"
            onClick={() => {
              setCategoryId(undefined);
              setScreen("profiles");
            }}
          >
            未分類
          </button>
          {categories().map((category) => (
            <button
              type="button"
              class="recipe-choice"
              onClick={() => {
                setCategoryId(category.id);
                setScreen("profiles");
              }}
            >
              {category.name}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setScreen("choose")}>
          戻る
        </button>
      </Show>
      <Show when={screen() === "profiles"}>
        <ProfileList categoryId={categoryId()} />
        <button type="button" onClick={() => setScreen("categories")}>
          戻る
        </button>
      </Show>
      <Show when={screen() === "create"}>
        <UploadProfile
          onCreated={() => {
            void loadCategories();
            setScreen("choose");
          }}
        />
        <button type="button" onClick={() => setScreen("choose")}>
          戻る
        </button>
      </Show>
    </div>
  );
}
