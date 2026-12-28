import "./styles.css";
import { For, Show } from "solid-js";
import { ChevronRightIcon } from "@/platform/ui/icons";
import { titleFor, type Drafts, type Titles } from "@/modules/thread/domain";

export function HistoryView(props: {
  drafts: Drafts;
  titles: Titles;
  onOpen: (id: string) => void;
}) {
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
              <For each={Object.entries(props.drafts).reverse()} keyed={([id]) => id}>
                {(entry) => (
                  <button class="history-item" onClick={() => props.onOpen(entry()[0])}>
                    <span class="history-copy">
                      <strong>{titleFor(entry()[1], props.titles[entry()[0]])}</strong>
                    </span>
                    <span class="arrow">
                      <ChevronRightIcon size={18} />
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
