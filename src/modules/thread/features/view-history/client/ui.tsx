import "./styles.css";
import { ChevronRight } from "lucide-solid";
import { For, Show } from "solid-js";
import { titleFor, type Drafts } from "@/modules/thread/domain";

export function HistoryView(props: { drafts: Drafts; onOpen: (id: string) => void }) {
  return (
    <section class="view on">
      <div class="history">
        <div class="history-inner">
          <h1>履歴</h1>
          <p>過去のチャット</p>
          <div class="history-list">
            <Show
              when={Object.keys(props.drafts).length}
              fallback={<div class="empty">履歴なし</div>}
            >
              <For each={Object.entries(props.drafts).reverse()}>
                {([id, messages]) => (
                  <button class="history-item" onClick={() => props.onOpen(id)}>
                    <span class="history-copy">
                      <strong>{titleFor(messages)}</strong>
                    </span>
                    <span class="arrow">
                      <ChevronRight size={18} aria-hidden="true" />
                    </span>
                  </button>
                )}
              </For>
            </Show>
          </div>
        </div>
      </div>
    </section>
  );
}
