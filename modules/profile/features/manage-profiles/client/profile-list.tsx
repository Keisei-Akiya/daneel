import "./styles.css";
import { For, onSettled, Show } from "solid-js";
import { createProfilesStore } from "./profile-list-store";

export function ProfileList(props: {
  categoryId?: string;
  refresh?: (refresh: () => Promise<void>) => void;
}) {
  const store = createProfilesStore(props.categoryId);
  props.refresh?.(store.refresh);
  onSettled(() => {
    void store.refresh();
  });
  return (
    <section aria-label="プロファイル一覧" class="profile-list">
      <Show when={store.profiles().length > 0} fallback={<p>プロファイルはまだありません。</p>}>
        <For each={store.profiles()}>
          {(profile) => (
            <article class="profile-card">
              <img src={`/api/profiles/${profile.id}/image`} alt={profile.name} />
              <div>
                <h2>{profile.name}</h2>
                <p>{profile.description}</p>
              </div>
            </article>
          )}
        </For>
      </Show>
    </section>
  );
}
