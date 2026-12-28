import { createEffect, Show } from "solid-js";
import { PlusIcon, SendIcon } from "@/platform/ui/icons";
import {
  PluginFields,
  PluginPill,
  PluginSuggestions,
  removePluginSlash,
} from "@/modules/plugin/client";
import type { State } from "@/modules/thread/features/conversation/client/state";
import type { transition } from "@/modules/thread/features/conversation/client/store";

export function Composer(props: {
  ref: (element: HTMLTextAreaElement) => void;
  state: State;
  dispatch: (event: Parameters<typeof transition>[1]) => State;
  newThreadId: () => string;
  onSent: (threadId: string) => void;
}) {
  let prompt!: HTMLTextAreaElement;
  let badge!: HTMLSpanElement;
  createEffect(
    () => props.state.pluginId,
    () => {
      requestAnimationFrame(() => {
        const width = badge.offsetWidth;
        prompt.style.textIndent = width ? `${width + 8}px` : "";
        badge.style.translate = `0 ${-prompt.scrollTop}px`;
      });
    },
  );
  const onField = (id: string, value: string, type: string) =>
    props.dispatch({ type: "field", id, value: type === "number" ? Number(value) : value });
  const onInput = () => {
    const value = prompt?.value ?? "";
    props.dispatch({
      type: "query",
      value,
      suggestOpen: (value.trim().split(/\s+/).at(-1) ?? "").startsWith("/"),
    });
  };
  const send = (event: SubmitEvent) => {
    event.preventDefault();
    const text = prompt?.value ?? "";
    if (!text.trim() && !props.state.pluginId) return;
    const before = props.state;
    const next = props.dispatch({ type: "send", text, threadId: props.newThreadId() });
    if (next === before) return;
    if (prompt) prompt.value = "";
    if (next.activeId) props.onSent(next.activeId);
  };
  const choosePlugin = (id: string) => {
    const input = prompt;
    if (input) input.value = removePluginSlash(input.value);
    props.dispatch({ type: "select-plugin", id });
    input?.focus();
  };
  return (
    <div class="composer-wrap">
      <form class="composer" onSubmit={send} autocomplete="off">
        <Show when={props.state.suggestOpen}>
          <PluginSuggestions
            hidden={props.state.activeId ? [] : ["rename"]}
            onPick={choosePlugin}
          />
        </Show>
        <div class="composer-options">
          <PluginFields
            pluginId={props.state.pluginId}
            values={props.state.fieldValues}
            onField={onField}
          />
        </div>
        <div class="composer-row">
          <button
            type="button"
            class="icon-btn"
            aria-label="機能を選択"
            onClick={() => props.dispatch({ type: "suggestions", open: !props.state.suggestOpen })}
          >
            <PlusIcon size={18} />
          </button>
          <div class="composer-input">
            <span class="composer-badge" ref={(element) => (badge = element)}>
              <PluginPill
                pluginId={props.state.pluginId}
                onRemove={() => props.dispatch({ type: "deselect-plugin" })}
              />
            </span>
            <textarea
              ref={(element) => {
                prompt = element;
                props.ref(element);
              }}
              rows={1}
              onScroll={(event) => {
                badge.style.translate = `0 ${-event.currentTarget.scrollTop}px`;
              }}
              placeholder="メッセージ"
              aria-label="メッセージ"
              onInput={onInput}
              onKeyDown={(event) => {
                if (event.key === "Escape") props.dispatch({ type: "suggestions", open: false });
                if (
                  event.key === "Enter" &&
                  (event.ctrlKey || event.metaKey) &&
                  !event.isComposing
                ) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
            />
          </div>
          <button class="send icon-btn" aria-label="送信" type="submit">
            <SendIcon size={18} />
          </button>
        </div>
      </form>
    </div>
  );
}
