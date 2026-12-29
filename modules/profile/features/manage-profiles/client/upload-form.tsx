import { For, Show, onSettled, createSignal } from "solid-js";
import type { ProfileCardItem } from "@/modules/profile/domain";
import { categoryFields } from "./category-fields";
import { createProfileUpload } from "./upload-store";
import { listCategories } from "./api";

export function UploadProfile(props: {
  artifactImageUrl?: string;
  onPickArtifact?: () => void;
  onClearArtifact?: () => void;
  onCreated: (profile: ProfileCardItem) => void;
}) {
  const store = createProfileUpload();
  const [categories, setCategories] = createSignal<{ id: string; name: string }[]>([]);
  const [selection, setSelection] = createSignal("uncategorized");
  const [newName, setNewName] = createSignal("");
  const [categoryError, setCategoryError] = createSignal("");
  const [fetchingArtifact, setFetchingArtifact] = createSignal(false);
  const refreshCategories = async () => {
    setCategoryError("");
    try {
      setCategories(await listCategories());
    } catch (error) {
      setCategoryError(error instanceof Error ? error.message : "分類を読み込めませんでした。");
    }
  };
  onSettled(() => void refreshCategories());
  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    if (fetchingArtifact() || store.loading()) return;
    const form = event.currentTarget;
    if (!(form instanceof HTMLFormElement)) return;
    const fields = categoryFields(selection(), newName());
    if (!fields) {
      setCategoryError("新しい分類名を入力してください。");
      return;
    }
    const data = new FormData(form);
    if (props.artifactImageUrl) {
      setFetchingArtifact(true);
      try {
        const response = await globalThis.fetch(props.artifactImageUrl);
        if (!response.ok) throw new Error();
        const blob = await response.blob();
        data.set("image", new File([blob], "artifact-image", { type: blob.type || "image/png" }));
      } catch {
        setCategoryError("選択した画像を取得できませんでした。別の画像を選んでください。");
        return;
      } finally {
        setFetchingArtifact(false);
      }
    }
    if ("categoryId" in fields) data.set("categoryId", fields.categoryId);
    if ("categoryName" in fields) data.set("categoryName", fields.categoryName);
    const profile = await store.submit(data);
    if (profile) {
      form.reset();
      setSelection("uncategorized");
      setNewName("");
      props.onCreated(profile);
      void refreshCategories();
    }
  };
  return (
    <form class="profile-form" onSubmit={submit}>
      <label>
        名前
        <input name="name" required maxlength="100" />
      </label>
      <label>
        説明
        <textarea name="description" maxlength="1000" rows="3" />
      </label>
      <label>
        分類
        <select
          value={selection()}
          onChange={(event) => setSelection(event.currentTarget.value)}
          onFocus={() => void refreshCategories()}
        >
          <option value="uncategorized">未分類</option>
          <For each={categories()}>
            {(category) => <option value={`category:${category.id}`}>{category.name}</option>}
          </For>
          <option value="new">＋ 新しい分類を作る</option>
        </select>
      </label>
      <Show when={selection() === "new"}>
        <label>
          新しい分類名
          <input
            value={newName()}
            onInput={(event) => setNewName(event.currentTarget.value)}
            required
            maxlength="100"
          />
        </label>
      </Show>
      <label>
        画像
        <Show
          when={props.artifactImageUrl}
          fallback={
            <input name="image" type="file" accept="image/png,image/jpeg,image/webp" required />
          }
        >
          {(url) => <img class="profile-upload-image" src={url()} alt="選択した画像" />}
        </Show>
      </label>
      <div class="profile-upload-image-actions">
        <button type="button" class="profile-upload-quiet" onClick={props.onPickArtifact}>
          アーティファクトから選ぶ
        </button>
        <Show when={props.artifactImageUrl}>
          <button type="button" class="profile-upload-quiet" onClick={props.onClearArtifact}>
            端末の画像を使う
          </button>
        </Show>
      </div>
      <button type="submit" disabled={store.loading() || fetchingArtifact()}>
        {store.loading() ? "送信中…" : "アップロードして作成"}
      </button>
      <Show when={categoryError()}>
        <p role="alert">{categoryError()}</p>
      </Show>
      <Show when={store.error()}>
        <p role="alert">{store.error()}</p>
      </Show>
    </form>
  );
}
