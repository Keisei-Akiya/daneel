export type FieldValue = string | number;
type Field =
  | { id: "depth"; label: string; type: "select"; options: readonly string[]; value: string }
  | { id: "sources"; label: string; type: "number"; min: number; max: number; value: number };
export type Plugin = {
  id: "image" | "research" | "profile" | "rename";
  name: string;
  slash: string;
  fields: readonly Field[];
};

export const PLUGINS: readonly Plugin[] = [
  {
    id: "image",
    name: "画像生成",
    slash: "/image",
    fields: [],
  },
  {
    id: "profile",
    name: "プロファイル",
    slash: "/profile",
    fields: [],
  },
  {
    id: "rename",
    name: "スレッド名変更",
    slash: "/rename",
    fields: [],
  },
  {
    id: "research",
    name: "Web検索",
    slash: "/research",
    fields: [
      {
        id: "depth",
        label: "範囲",
        type: "select",
        options: ["概要", "標準", "詳しく"],
        value: "標準",
      },
      { id: "sources", label: "最大件数", type: "number", min: 1, max: 10, value: 5 },
    ],
  },
];
export const removePluginSlash = (value: string): string => {
  const trimmed = value.trimEnd();
  const command = PLUGINS.find(({ slash }) => trimmed.endsWith(slash));
  if (!command) return value;
  const prefix = trimmed.slice(0, -command.slash.length);
  if (prefix && !/\s$/.test(prefix)) return value;
  const text = prefix.trimEnd();
  return text ? `${text} ` : "";
};
export const pluginById = (id: string | null): Plugin | null =>
  PLUGINS.find((plugin) => plugin.id === id) ?? null;
export const fieldDefaults = (plugin: Plugin): Record<string, FieldValue> =>
  Object.fromEntries(plugin.fields.map((field) => [field.id, field.value]));
