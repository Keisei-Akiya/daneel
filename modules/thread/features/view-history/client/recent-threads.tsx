import "./recent-threads.css";
import { For } from "solid-js";
import { titleFor, type Drafts, type Titles } from "@/modules/thread/domain";

export function RecentThreads(props: {
  drafts: Drafts;
  titles: Titles;
  activeId: string | null | undefined;
  onOpen: (id: string) => void;
}) {
  return (
    <div class="threads">
      <For each={Object.entries(props.drafts).reverse()} keyed={([id]) => id}>
        {(entry) => (
          <button
            class="thread"
            aria-current={entry()[0] === props.activeId ? "true" : undefined}
            onClick={() => props.onOpen(entry()[0])}
          >
            {titleFor(entry()[1], props.titles[entry()[0]])}
          </button>
        )}
      </For>
    </div>
  );
}
