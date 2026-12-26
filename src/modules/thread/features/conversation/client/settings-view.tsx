import "./settings.css";
import { For, type JSX } from "solid-js";
import type { Theme } from "@/platform/ui/theme";

export function SettingsView(props: {
  theme: string | undefined;
  onTheme: (theme: Theme) => void;
  children: JSX.Element;
}) {
  return (
    <section class="view on">
      <div class="settings">
        <div class="settings-inner">
          <h1>設定</h1>
          <p class="settings-intro">テーマ</p>
          <fieldset class="theme-options" aria-label="テーマ">
            <For
              each={
                [
                  { value: "light", label: "Solarized Light" },
                  { value: "dark", label: "Solarized Dark" },
                ] as const
              }
            >
              {(item) => (
                <label class="theme-option">
                  <input
                    type="radio"
                    name="theme"
                    value={item.value}
                    checked={props.theme === item.value}
                    onChange={() => props.onTheme(item.value)}
                  />
                  <span>{item.label}</span>
                </label>
              )}
            </For>
          </fieldset>
          <p class="settings-intro">Recipe</p>
          {props.children}
        </div>
      </div>
    </section>
  );
}
