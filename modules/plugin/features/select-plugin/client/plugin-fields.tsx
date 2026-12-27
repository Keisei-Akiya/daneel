import { For } from "solid-js";
import { pluginById } from "@/modules/plugin/domain";

export function PluginFields(props: {
  pluginId: Parameters<typeof pluginById>[0];
  values: Record<string, string | number | undefined>;
  onField: (id: string, value: string, type: string) => void;
}) {
  return (
    <div class="plugin-fields">
      <For each={pluginById(props.pluginId)?.fields ?? []}>
        {(field) => (
          <label class="field">
            {field.label}
            {field.type === "select" ? (
              <select
                value={props.values[field.id] ?? field.value}
                onChange={(e) => props.onField(field.id, e.currentTarget.value, "select")}
              >
                <For each={field.options}>{(option) => <option>{option}</option>}</For>
              </select>
            ) : (
              <input
                type={field.type}
                value={props.values[field.id] ?? field.value}
                placeholder={field.type === "text" ? field.placeholder : undefined}
                min={field.type === "number" ? field.min : undefined}
                max={field.type === "number" ? field.max : undefined}
                onChange={(e) =>
                  props.onField(field.id, e.currentTarget.value, e.currentTarget.type)
                }
              />
            )}
          </label>
        )}
      </For>
    </div>
  );
}
