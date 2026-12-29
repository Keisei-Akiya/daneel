import { For } from "solid-js";
import type { ProfileCategoryItem, ProfileCardItem } from "@/modules/profile/domain";
import { ProfileList } from "./profile-list";
import { UploadProfile } from "./upload-form";

type ProfileCardProps =
  | { kind: "menu"; onList: () => void; onCreate: () => void }
  | {
      kind: "categories";
      categories: ProfileCategoryItem[];
      onChoose: (id: string | null, name: string) => void;
    }
  | {
      kind: "list";
      categoryName: string;
      profiles: ProfileCardItem[];
      onSelect?: ((profile: ProfileCardItem) => void) | undefined;
    }
  | {
      kind: "upload";
      artifactImageUrl?: string;
      onPickArtifact?: () => void;
      onClearArtifact?: () => void;
      onCreated: (profile: ProfileCardItem) => void;
    }
  | { kind: "created"; profile: ProfileCardItem };

export function ProfileCard(props: ProfileCardProps) {
  return (
    <div class="plugin-result" data-testid={`profile-${props.kind}-card`}>
      {props.kind === "menu" ? (
        <>
          <div class="result-head">プロファイル</div>
          <div class="recipe-choices">
            <button type="button" class="recipe-choice" onClick={props.onList}>
              一覧を見る
            </button>
            <button type="button" class="recipe-choice" onClick={props.onCreate}>
              作成する
            </button>
          </div>
        </>
      ) : props.kind === "categories" ? (
        <>
          <div class="result-head">分類を選択</div>
          <div class="recipe-choices">
            <button
              type="button"
              class="recipe-choice"
              onClick={() => props.onChoose(null, "未分類")}
            >
              未分類
            </button>
            <For each={props.categories}>
              {(category) => (
                <button
                  type="button"
                  class="recipe-choice"
                  onClick={() => props.onChoose(category.id, category.name)}
                >
                  {category.name}
                </button>
              )}
            </For>
          </div>
        </>
      ) : props.kind === "list" ? (
        <>
          <div class="result-head">{props.categoryName}</div>
          <ProfileList profiles={props.profiles} onSelect={props.onSelect} />
        </>
      ) : props.kind === "upload" ? (
        <UploadProfile
          artifactImageUrl={props.artifactImageUrl}
          onPickArtifact={props.onPickArtifact}
          onClearArtifact={props.onClearArtifact}
          onCreated={props.onCreated}
        />
      ) : (
        <section aria-label="作成したプロファイル" class="profile-list">
          <article class="profile-card">
            <img src={`/api/profiles/${props.profile.id}/image`} alt={props.profile.name} />
            <div>
              <h2>{props.profile.name}</h2>
              <p>{props.profile.description}</p>
            </div>
          </article>
        </section>
      )}
    </div>
  );
}
