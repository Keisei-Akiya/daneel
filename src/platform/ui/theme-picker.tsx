import "./theme-picker.css";
import { For } from "solid-js";
import { createTheme } from "./theme";

const THEMES = [
  { value: "light", label: "Solarized Light" },
  { value: "dark", label: "Solarized Dark" },
] as const;

export function ThemePicker() {
  const theme = createTheme();
  return (
    <fieldset class="theme-options" aria-label="テーマ">
      <For each={THEMES}>
        {(item) => (
          <label class="theme-option">
            <input
              type="radio"
              name="theme"
              value={item.value}
              checked={theme.theme() === item.value}
              onChange={() => theme.change(item.value)}
            />
            <span>{item.label}</span>
          </label>
        )}
      </For>
    </fieldset>
  );
}
