import { Show } from "solid-js";
import { pluginById } from "@/modules/plugin/domain";
import { XIcon } from "@/platform/ui/icons";

export function PluginPill(props: {
  pluginId: Parameters<typeof pluginById>[0];
  onRemove: () => void;
}) {
  return (
    <Show when={pluginById(props.pluginId)}>
      {(plugin) => (
        <span class="plugin-pill">
          {plugin().name}
          <button type="button" aria-label="機能を解除" onClick={props.onRemove}>
            <XIcon size={14} />
          </button>
        </span>
      )}
    </Show>
  );
}
