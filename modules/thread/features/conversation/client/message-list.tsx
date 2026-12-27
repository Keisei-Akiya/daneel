import { For, Show } from "solid-js";
import type { Message } from "@/modules/thread/domain";

export function MessageList(props: {
  ref: (element: HTMLDivElement) => void;
  messages: Message[];
  onFile: (index: number, file: File) => void;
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
              <MessageView message={message} index={index()} onFile={props.onFile} />
            )}
          </For>
        </Show>
      </div>
    </div>
  );
}

function renderMessage(props: {
  message: Message;
  index: number;
  onFile: (index: number, file: File) => void;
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
  return (
    <div class="msg assistant">
      <div class="plugin-result image-input-card">
        <div class="result-head">
          {message.name}
          <span class="result-label">画像デモ</span>
        </div>
        <label class="file-pick">
          画像を選択
          <input
            type="file"
            accept="image/*"
            onChange={(e) => {
              const selected = e.currentTarget.files?.[0];
              if (selected) props.onFile(props.index, selected);
            }}
          />
        </label>
        <Show when={message.previewUrl}>
          <img class="local-preview" src={message.previewUrl} alt={message.name} />
        </Show>
        <span class="result-note">この画面内でプレビューします。送信しません。</span>
        <Show when={message.fileName}>
          <span class="result-note">選択: {message.fileName}</span>
        </Show>
      </div>
    </div>
  );
}

function MessageView(props: Parameters<typeof renderMessage>[0]) {
  return <>{renderMessage(props)}</>;
}
