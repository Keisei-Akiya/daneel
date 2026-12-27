import "./styles.css";
import { For } from "solid-js";
import { PLUGINS } from "@/modules/plugin/domain";

export function PluginSuggestions(props: { onPick: (pluginId: string) => void }) {
  return (
    <div class="suggestions">
      <p>機能</p>
      <For each={PLUGINS}>
        {(plugin) => (
          <button type="button" class="suggestion" onClick={() => props.onPick(plugin.id)}>
            {plugin.name} <small>{plugin.slash}</small>
          </button>
        )}
      </For>
    </div>
  );
}
