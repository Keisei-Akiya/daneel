export type Theme = "light" | "dark";

const KEY = "daneel-theme";

export const preferredTheme = (): Theme => {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "dark" || saved === "light") return saved;
    return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  } catch {
    return "light";
  }
};

export const rememberTheme = (theme: Theme): void => {
  try {
    localStorage.setItem(KEY, theme);
  } catch {}
};
