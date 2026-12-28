import { For, Show } from "solid-js";
import { RecipeChoiceCard, RecipeJobCard, RecipeRunCard } from "@/modules/imagine/client";
import { ProfileCard } from "@/modules/profile/client";
import type { Message } from "@/modules/thread/domain";
import type { RecipeListItem } from "@/packages/contracts/recipe";

export function MessageList(props: {
  ref: (element: HTMLDivElement) => void;
  messages: Message[];
  recipes: readonly RecipeListItem[];
  onChoose: (index: number, recipeName: string) => void;
  onStarted: (index: number, jobId: string) => void;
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
                started={started(props.messages[index() + 1])}
                recipes={props.recipes}
                onChoose={props.onChoose}
                onStarted={props.onStarted}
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

function renderMessage(props: {
  message: Message;
  index: number;
  started: boolean;
  recipes: readonly RecipeListItem[];
  onChoose: (index: number, recipeName: string) => void;
  onStarted: (index: number, jobId: string) => void;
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
  if (message.kind === "profile")
    return (
      <div class="msg assistant">
        <ProfileCard />
      </div>
    );
  if (message.kind === "recipe-choice")
    return (
      <div class="msg assistant">
        <RecipeChoiceCard
          recipes={props.recipes}
          onChoose={(name) => props.onChoose(props.index, name)}
        />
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
        onStarted={(jobId) => props.onStarted(props.index, jobId)}
      />
    </div>
  );
}

function MessageView(props: Parameters<typeof renderMessage>[0]) {
  return <>{renderMessage(props)}</>;
}
