import { createSignal, onSettled } from "solid-js";

export type Theme = "light" | "dark";

const KEY = "daneel-theme";

const preferredTheme = (): Theme => {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "dark" || saved === "light") return saved;
    return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  } catch {
    return "light";
  }
};

const rememberTheme = (theme: Theme): void => {
  try {
    localStorage.setItem(KEY, theme);
  } catch {}
};

export function createTheme() {
  const [theme, setTheme] = createSignal<Theme>("light");
  const apply = (value: Theme) => {
    document.documentElement.dataset.theme = value;
    setTheme(value);
  };
  onSettled(() => apply(preferredTheme()));
  return {
    theme,
    change: (value: Theme) => {
      apply(value);
      rememberTheme(value);
    },
  };
}
