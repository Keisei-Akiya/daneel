export type FieldValue = string | number;
export type Field =
  | { id: "name"; label: string; type: "text"; value: string; placeholder: string }
  | { id: "depth"; label: string; type: "select"; options: readonly string[]; value: string }
  | { id: "sources"; label: string; type: "number"; min: number; max: number; value: number };
export type Plugin = {
  id: "image" | "research";
  name: string;
  slash: string;
  fields: readonly Field[];
};

export const PLUGINS: readonly Plugin[] = [
  {
    id: "image",
    name: "画像",
    slash: "/image",
    fields: [{ id: "name", label: "画像名", type: "text", value: "", placeholder: "画像名" }],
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
export const pluginById = (id: string | null): Plugin | null =>
  PLUGINS.find((plugin) => plugin.id === id) ?? null;
export const fieldDefaults = (plugin: Plugin): Record<string, FieldValue> =>
  Object.fromEntries(plugin.fields.map((field) => [field.id, field.value]));
