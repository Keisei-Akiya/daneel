import { For, Show } from "solid-js";
import {
  RecipeChoiceCard,
  RecipeDeleteCard,
  RecipeEditCard,
  RecipeJobCard,
  RecipeRunCard,
} from "@/modules/imagine/client";
import type { ImagePick } from "@/modules/imagine/client";
import { ProfileCard } from "@/modules/profile/client";
import type { ProfileCardItem } from "@/modules/profile/client";
import type { Message } from "@/modules/thread/domain";
import type { RecipeListItem } from "@/packages/contracts/recipe";

export function MessageList(props: {
  ref: (element: HTMLDivElement) => void;
  messages: Message[];
  recipes: readonly RecipeListItem[];
  onChoose: (index: number, recipeName: string) => void;
  onStarted: (index: number, jobId: string) => void;
  onEdit: (index: number, recipeName: string | null) => void;
  onSaved: (index: number, recipeName: string) => void;
  onDelete: (index: number, recipeName: string) => void;
  onDeleted: (index: number, recipeName: string) => void;
  onDeleteCancelled: (index: number, recipeName: string) => void;
  onProfileList: (index: number) => void;
  onProfileCreate: (index: number) => void;
  onPickArtifact: (index: number) => void;
  onClearArtifact: (index: number) => void;
  onProfileCategory: (index: number, id: string | null, name: string) => void;
  onPickProfile: (pick: ImagePick) => void;
  onProfileCreated: (index: number, profile: ProfileCardItem) => void;
}) {
  return (
    <div class="log" ref={(element) => props.ref(element)}>
      <div class="log-inner">
        <Show
          when={props.messages.length}
          fallback={
            <div class="empty">
              <h1>何でも聞いてください。</h1>
            </div>
          }
        >
          <For each={props.messages}>
            {(message, index) => (
              <MessageView
                message={message}
                index={index()}
                latest={index() === props.messages.length - 1}
                started={started(props.messages[index() + 1])}
                recipes={props.recipes}
                onChoose={props.onChoose}
                onStarted={props.onStarted}
                onEdit={props.onEdit}
                onSaved={props.onSaved}
                onDelete={props.onDelete}
                onDeleted={props.onDeleted}
                onDeleteCancelled={props.onDeleteCancelled}
                saved={saved(props.messages[index() + 1])}
                onProfileList={props.onProfileList}
                onProfileCreate={props.onProfileCreate}
                onPickArtifact={props.onPickArtifact}
                onClearArtifact={props.onClearArtifact}
                onProfileCategory={props.onProfileCategory}
                onProfileCreated={props.onProfileCreated}
                onPickProfile={props.onPickProfile}
              />
            )}
          </For>
        </Show>
      </div>
    </div>
  );
}

const started = (next: Message | undefined) =>
  next?.role === "assistant" && next.kind === "recipe-job";

const saved = (next: Message | undefined) =>
  next?.role === "assistant" && next.kind === "recipe-saved";

function renderMessage(props: {
  message: Message;
  index: number;
  started: boolean;
  saved: boolean;
  recipes: readonly RecipeListItem[];
  onChoose: (index: number, recipeName: string) => void;
  onStarted: (index: number, jobId: string) => void;
  onEdit: (index: number, recipeName: string | null) => void;
  onSaved: (index: number, recipeName: string) => void;
  onDelete: (index: number, recipeName: string) => void;
  onDeleted: (index: number, recipeName: string) => void;
  onDeleteCancelled: (index: number, recipeName: string) => void;
  onProfileList: (index: number) => void;
  onProfileCreate: (index: number) => void;
  onPickArtifact: (index: number) => void;
  onClearArtifact: (index: number) => void;
  onProfileCategory: (index: number, id: string | null, name: string) => void;
  onPickProfile: (pick: ImagePick) => void;
  onProfileCreated: (index: number, profile: ProfileCardItem) => void;
}) {
  const message = props.message;
  if (message.role === "user")
    return (
      <div class="msg user">
        <p>{message.text}</p>
      </div>
    );
  if (message.kind === "text")
    return (
      <div class="msg assistant">
        <p>{message.text}</p>
      </div>
    );
  if (message.kind === "research")
    return (
      <div class="msg assistant">
        <div class="plugin-result">
          <div class="result-head">
            Web検索 <span class="result-label">デモ</span>
          </div>
          <p>「{message.text}」の調査例</p>
          <ul class="result-list">
            <li>背景と主な論点を整理しました。</li>
            <li>情報の新しさと出典を確認します。</li>
            <li>気になる論点を指定すると、さらに絞り込めます。</li>
          </ul>
          <span class="result-note">検索サービスには接続しません。</span>
        </div>
      </div>
    );
  if (message.kind === "profile-menu")
    return (
      <div class="msg assistant">
        <ProfileCard
          kind="menu"
          onList={() => props.onProfileList(props.index)}
          onCreate={() => props.onProfileCreate(props.index)}
        />
      </div>
    );
  if (message.kind === "profile-categories")
    return (
      <div class="msg assistant">
        <ProfileCard
          kind="categories"
          categories={message.categories}
          onChoose={(id, name) => props.onProfileCategory(props.index, id, name)}
        />
      </div>
    );
  if (message.kind === "profile-list")
    return (
      <div class="msg assistant">
        <ProfileCard kind="list" categoryName={message.categoryName} profiles={message.profiles} />
      </div>
    );
  if (message.kind === "profile-upload")
    return (
      <div class="msg assistant">
        <ProfileCard
          kind="upload"
          artifactImageUrl={message.artifactImageUrl}
          onPickArtifact={() => props.onPickArtifact(props.index)}
          onClearArtifact={() => props.onClearArtifact(props.index)}
          onCreated={(profile) => props.onProfileCreated(props.index, profile)}
        />
      </div>
    );
  if (message.kind === "profile-created")
    return (
      <div class="msg assistant">
        <ProfileCard kind="created" profile={message.profile} />
      </div>
    );
  if (message.kind === "recipe-choice")
    return (
      <div class="msg assistant">
        <RecipeChoiceCard
          recipes={props.recipes}
          onChoose={(name) => props.onChoose(props.index, name)}
          onEdit={(name) => props.onEdit(props.index, name)}
          onCreate={() => props.onEdit(props.index, null)}
        />
      </div>
    );
  if (message.kind === "recipe-edit")
    return (
      <div class="msg assistant">
        <RecipeEditCard
          recipeName={message.recipeName}
          saved={props.saved}
          onSaved={(name) => props.onSaved(props.index, name)}
          onDelete={(name) => props.onDelete(props.index, name)}
        />
      </div>
    );
  if (message.kind === "recipe-delete-confirm")
    return (
      <div class="msg assistant">
        <RecipeDeleteCard
          recipeName={message.recipeName}
          onDeleted={() => props.onDeleted(props.index, message.recipeName)}
          onCancelled={() => props.onDeleteCancelled(props.index, message.recipeName)}
        />
      </div>
    );
  if (message.kind === "recipe-deleted")
    return (
      <div class="msg assistant">
        <p>レシピ「{message.recipeName}」を削除しました。</p>
      </div>
    );
  if (message.kind === "recipe-delete-cancelled")
    return (
      <div class="msg assistant">
        <p>レシピ「{message.recipeName}」の削除を取り消しました。</p>
      </div>
    );
  if (message.kind === "recipe-saved")
    return (
      <div class="msg assistant">
        <p>レシピ「{message.recipeName}」を保存しました。</p>
      </div>
    );
  if (message.kind === "recipe-job")
    return (
      <div class="msg assistant">
        <RecipeJobCard recipeName={message.recipeName} jobId={message.jobId} />
      </div>
    );
  return (
    <div class="msg assistant">
      <RecipeRunCard
        recipes={props.recipes}
        recipeName={message.recipeName}
        text={message.text}
        started={props.started}
        images={message.images}
        onPickProfile={(slot, images) =>
          props.onPickProfile({
            index: props.index,
            slot,
            images,
          })
        }
        onStarted={(jobId) => props.onStarted(props.index, jobId)}
      />
    </div>
  );
}

const CONTROLS: ReadonlySet<string> = new Set([
  "profile-menu",
  "profile-categories",
  "profile-upload",
  "recipe-choice",
  "recipe-edit",
  "recipe-delete-confirm",
  "recipe-run",
]);

const locked = (message: Message, latest: boolean) =>
  !latest && message.role === "assistant" && CONTROLS.has(message.kind);

function MessageView(props: Parameters<typeof renderMessage>[0] & { latest: boolean }) {
  return (
    <div class="turn" inert={locked(props.message, props.latest)}>
      {renderMessage(props)}
    </div>
  );
}
