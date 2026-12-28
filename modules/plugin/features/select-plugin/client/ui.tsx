import "./styles.css";
import { For } from "solid-js";
import { PLUGINS } from "@/modules/plugin/domain";

export function PluginSuggestions(props: {
  hidden: readonly string[];
  onPick: (pluginId: string) => void;
}) {
  return (
    <div class="suggestions">
      <p>機能</p>
      <For each={PLUGINS.filter((plugin) => !props.hidden.includes(plugin.id))}>
        {(plugin) => (
          <button type="button" class="suggestion" onClick={() => props.onPick(plugin.id)}>
            {plugin.name} <small>{plugin.slash}</small>
          </button>
        )}
      </For>
    </div>
  );
}
