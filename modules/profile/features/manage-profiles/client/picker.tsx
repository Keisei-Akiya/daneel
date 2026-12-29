import "./styles.css";
import { createSignal, For, onSettled, Show } from "solid-js";
import { XIcon } from "@/platform/ui/icons";
import type { ProfileCardItem, ProfileCategoryItem } from "@/modules/profile/domain";
import { listCategories, listProfiles } from "./api";
import { ProfileList } from "./profile-list";

export function ProfilePicker(props: {
  onPick: (profile: ProfileCardItem) => void;
  onClose: () => void;
}) {
  let dialog!: HTMLDialogElement;
  let body!: HTMLDivElement;
  const [categories, setCategories] = createSignal<ProfileCategoryItem[]>([]);
  const [chosen, setChosen] = createSignal<{ name: string; profiles: ProfileCardItem[] }>();
  const [error, setError] = createSignal("");

  onSettled(() => {
    dialog.showModal();
    body.focus();
    void listCategories()
      .then(setCategories)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : ""));
  });
  const choose = (id: string | null, name: string) =>
    void listProfiles(id ?? undefined).then((profiles) => setChosen({ name, profiles }));

  return (
    <dialog
      ref={(element) => (dialog = element)}
      class="profile-picker"
      aria-label="プロファイルから選ぶ"
      onClose={() => props.onClose()}
      onClick={(event) => event.target === dialog && dialog.close()}
    >
      <div ref={(element) => (body = element)} class="profile-picker-body" tabindex={-1}>
        <div class="profile-picker-head">
          <h2>{chosen()?.name ?? "分類を選択"}</h2>
          <button type="button" aria-label="閉じる" onClick={() => dialog.close()}>
            <XIcon size={20} />
          </button>
        </div>
        <Show when={error()}>
          <p role="alert">{error()}</p>
        </Show>
        <Show
          when={chosen()}
          fallback={
            <div class="profile-picker-categories">
              <button type="button" onClick={() => choose(null, "未分類")}>
                未分類
              </button>
              <For each={categories()}>
                {(category) => (
                  <button type="button" onClick={() => choose(category.id, category.name)}>
                    {category.name}
                  </button>
                )}
              </For>
            </div>
          }
        >
          {(current) => (
            <>
              <button
                type="button"
                class="profile-picker-back"
                onClick={() => setChosen(undefined)}
              >
                分類に戻る
              </button>
              <ProfileList profiles={current().profiles} onSelect={props.onPick} />
            </>
          )}
        </Show>
      </div>
    </dialog>
  );
}
