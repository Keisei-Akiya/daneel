import { Plus, Send } from "lucide-solid";
import { Show } from "solid-js";
import { RecipeSelect } from "@/modules/imagine/client";
import { PluginFields, PluginPill, PluginSuggestions } from "@/modules/plugin/client";
import type { State } from "./state";
import type { transition } from "./store";

export function Composer(props: {
  ref: (element: HTMLTextAreaElement) => void;
  state: State;
  dispatch: (event: Parameters<typeof transition>[1]) => void;
  nextSequence: () => number;
  onSent: (threadId: string) => void;
}) {
  let prompt!: HTMLTextAreaElement;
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
    if (/^\/image\b/i.test(text.trim()) && !/^\/image\s+name\s*:\s*.+$/i.test(text.trim())) return;
    const sequence = props.nextSequence();
    props.dispatch({ type: "send", text, sequence });
    if (prompt) prompt.value = "";
    props.onSent(props.state.activeId ?? `chat-${sequence}`);
  };
  const choosePlugin = (id: string) => {
    const input = prompt;
    if (input)
      input.value = input.value.replace(/(?:^|\s)\/(?:image|research)\s*$/, " ").trimStart();
    props.dispatch({ type: "select-plugin", id });
    input?.focus();
  };
  const suggestion = (action: string, value?: string) => {
    if (!prompt) return;
    if (action === "plugin") {
      choosePlugin(value ?? "");
      return;
    }
    prompt.value =
      action === "complete-image"
        ? "/image name:"
        : action === "example"
          ? `/image name:${value}`
          : `/${value}`;
    prompt.focus();
    props.dispatch({ type: "query", value: prompt.value, suggestOpen: action !== "example" });
  };

  return (
    <div class="composer-wrap">
      <form class="composer" onSubmit={send} autocomplete="off">
        <Show when={props.state.suggestOpen}>
          <PluginSuggestions onPick={suggestion} />
        </Show>
        <textarea
          ref={(element) => {
            prompt = element;
            props.ref(element);
          }}
          rows={2}
          placeholder="メッセージ"
          aria-label="メッセージ"
          onInput={onInput}
          onKeyDown={(event) => {
            if (event.key === "Escape") props.dispatch({ type: "suggestions", open: false });
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <PluginFields
          pluginId={props.state.pluginId}
          values={props.state.fieldValues}
          onField={onField}
        />
        <div class="composer-foot">
          <div class="left-tools">
            <button
              type="button"
              class="icon-btn"
              aria-label="機能を選択"
              onClick={() =>
                props.dispatch({ type: "suggestions", open: !props.state.suggestOpen })
              }
            >
              <Plus size={18} aria-hidden="true" />
            </button>
            <RecipeSelect
              recipes={props.state.recipes}
              selected={props.state.recipeName}
              onSelect={(name) => props.dispatch({ type: "select-recipe", name })}
              onDeselect={() => props.dispatch({ type: "deselect-recipe" })}
            />
            <PluginPill
              pluginId={props.state.pluginId}
              onRemove={() => props.dispatch({ type: "deselect-plugin" })}
            />
          </div>
          <button class="send icon-btn" aria-label="送信" type="submit">
            <Send size={18} aria-hidden="true" />
          </button>
        </div>
      </form>
    </div>
  );
}
