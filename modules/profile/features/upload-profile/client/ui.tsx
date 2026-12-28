import { For, Show, onSettled, createSignal } from "solid-js";
import { createProfileUpload } from "./store";
import { listProfileCategories } from "./api";

export function UploadProfile(props: { onCreated: () => void }) {
  const store = createProfileUpload();
  const [categories, setCategories] = createSignal<{ id: string; name: string }[]>([]);
  onSettled(() => void listProfileCategories().then(setCategories));
  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!(form instanceof HTMLFormElement)) return;
    if (await store.submit(new FormData(form))) {
      form.reset();
      props.onCreated();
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
        分類（任意）
        <input name="categoryName" maxlength="100" list="profile-categories" />
        <datalist id="profile-categories">
          <For each={categories()}>{(category) => <option value={category.name} />}</For>
        </datalist>
      </label>
      <label>
        画像
        <input name="image" type="file" accept="image/png,image/jpeg,image/webp" required />
      </label>
      <button type="submit" disabled={store.loading()}>
        {store.loading() ? "送信中…" : "アップロードして作成"}
      </button>
      <Show when={store.error()}>
        <p role="alert">{store.error()}</p>
      </Show>
    </form>
  );
}
