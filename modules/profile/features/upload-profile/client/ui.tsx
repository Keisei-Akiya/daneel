import { Show } from "solid-js";
import { createProfileUpload } from "./store";

export function UploadProfile(props: { onCreated: () => void }) {
  const store = createProfileUpload();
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
