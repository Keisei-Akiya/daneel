import "./recent-threads.css";
import { For } from "solid-js";
import { titleFor, type Drafts } from "@/modules/thread/domain";

export function RecentThreads(props: {
  drafts: Drafts;
  activeId: string | null | undefined;
  onOpen: (id: string) => void;
}) {
  return (
    <div class="threads">
      <For each={Object.entries(props.drafts).reverse()}>
        {([id, messages]) => (
          <button
            class="thread"
            aria-current={id === props.activeId ? "true" : undefined}
            onClick={() => props.onOpen(id)}
          >
            {titleFor(messages)}
          </button>
        )}
      </For>
    </div>
  );
}
