import "./styles.css";
import { For } from "solid-js";
import { PLUGINS } from "@/modules/plugin/domain";

export function PluginSuggestions(props: { onPick: (action: string, value?: string) => void }) {
  return (
    <div class="suggestions">
      <p>機能</p>
      <For each={PLUGINS}>
        {(plugin) => (
          <button
            type="button"
            class="suggestion"
            onClick={() => props.onPick("plugin", plugin.id)}
          >
            {plugin.name} <small>{plugin.slash}</small>
          </button>
        )}
      </For>
      <button type="button" class="suggestion" onClick={() => props.onPick("complete-image")}>
        /image name:
      </button>
      <For each={["旅行の写真", "レシート", "料理の写真"]}>
        {(name) => (
          <button type="button" class="suggestion" onClick={() => props.onPick("example", name)}>
            {name}
          </button>
        )}
      </For>
    </div>
  );
}
