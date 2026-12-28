import "./styles.css";
import { For, Show } from "solid-js";
import type { ProfileCardItem } from "@/modules/profile/domain";

export function ProfileList(props: {
  profiles: ProfileCardItem[];
  onSelect?: ((profile: ProfileCardItem) => void) | undefined;
}) {
  return (
    <section aria-label="プロファイル一覧" class="profile-list">
      <Show when={props.profiles.length > 0} fallback={<p>プロファイルはまだありません。</p>}>
        <For each={props.profiles}>
          {(profile) => (
            <article class="profile-card">
              <img src={`/api/profiles/${profile.id}/image`} alt={profile.name} />
              <div>
                <h2>{profile.name}</h2>
                <p>{profile.description}</p>
                <Show when={props.onSelect}>
                  {(select) => (
                    <button
                      type="button"
                      class="recipe-choice"
                      aria-label={`${profile.name}を使う`}
                      onClick={() => select()(profile)}
                    >
                      この画像を使う
                    </button>
                  )}
                </Show>
              </div>
            </article>
          )}
        </For>
      </Show>
    </section>
  );
}
