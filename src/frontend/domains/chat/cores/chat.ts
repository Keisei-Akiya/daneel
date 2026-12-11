export type View = "chat" | "history" | "settings";
export type Theme = "light" | "dark";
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
export type Message =
  | { role: "user"; text: string; pluginId: Plugin["id"] | null }
  | { role: "assistant"; kind: "text"; text: string }
  | {
      role: "assistant";
      kind: "image-input";
      pluginId: "image";
      name: string;
      fileName?: string;
      previewUrl?: string;
    }
  | {
      role: "assistant";
      kind: "research";
      pluginId: "research";
      text: string;
      fields: Record<string, FieldValue>;
    };
export type RecipeOption =
  | {
      name: string;
      validation: 1;
      slots: readonly { name: string; label: string; min: number; max: number }[];
      ui: { fields: readonly { kind: string; name: string; label: string; options?: string[] }[] };
    }
  | { name: string; validation: 0; error: string };
export type Drafts = Record<string, Message[]>;
export type State = {
  view: View;
  theme: Theme;
  activeId: string | null;
  drafts: Drafts;
  pluginId: Plugin["id"] | null;
  recipes: readonly RecipeOption[];
  recipeName: string | null;
  fieldValues: Record<string, FieldValue>;
  query: string;
  suggestOpen: boolean;
  menuOpen: boolean;
};
export type Event =
  | { type: "new-chat" }
  | { type: "open-chat"; id: string }
  | { type: "view"; view: View }
  | { type: "menu" }
  | { type: "close-menu" }
  | { type: "select-plugin"; id: string }
  | { type: "deselect-plugin" }
  | { type: "recipes-loaded"; recipes: readonly RecipeOption[] }
  | { type: "select-recipe"; name: string }
  | { type: "deselect-recipe" }
  | { type: "field"; id: string; value: FieldValue }
  | { type: "query"; value: string; suggestOpen: boolean }
  | { type: "suggestions"; open: boolean }
  | { type: "send"; text: string; sequence: number }
  | { type: "image-file"; index: number; fileName: string; previewUrl: string }
  | { type: "theme"; theme: Theme };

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

export const initialState = (): State => ({
  view: "chat",
  theme: "light",
  activeId: null,
  drafts: {},
  pluginId: null,
  recipes: [],
  recipeName: null,
  fieldValues: {},
  query: "",
  suggestOpen: false,
  menuOpen: false,
});
export const currentMessages = (state: State): Message[] =>
  state.activeId ? (state.drafts[state.activeId] ?? []) : [];
export const pluginById = (id: string | null): Plugin | null =>
  PLUGINS.find((plugin) => plugin.id === id) ?? null;
export const titleFor = (messages: Message[]): string => {
  const text = messages.find((message) => message.role === "user")?.text ?? "新しい会話";
  return text.length > 34 ? `${text.slice(0, 34)}…` : text;
};
const fieldDefaults = (plugin: Plugin): Record<string, FieldValue> =>
  Object.fromEntries(plugin.fields.map((field) => [field.id, field.value]));
const normalResponse = (text: string): Message => ({
  role: "assistant",
  kind: "text",
  text: `「${text}」についてですね。`,
});
const withThread = (state: State, id: string, messages: Message[]): State => ({
  ...state,
  drafts: { ...state.drafts, [id]: messages },
});

export const transition = (state: State, event: Event): State => {
  switch (event.type) {
    case "new-chat":
      return { ...initialState(), drafts: state.drafts, recipes: state.recipes };
    case "open-chat":
      return {
        ...state,
        view: "chat",
        activeId: event.id,
        pluginId: null,
        recipeName: null,
        fieldValues: {},
        query: "",
        suggestOpen: false,
        menuOpen: false,
      };
    case "view":
      return { ...state, view: event.view, suggestOpen: false, menuOpen: false };
    case "menu":
      return { ...state, menuOpen: !state.menuOpen };
    case "close-menu":
      return { ...state, menuOpen: false };
    case "select-plugin": {
      const plugin = pluginById(event.id);
      return {
        ...state,
        pluginId: plugin?.id ?? null,
        recipeName: null,
        fieldValues: plugin ? fieldDefaults(plugin) : {},
        suggestOpen: false,
      };
    }
    case "deselect-plugin":
      return { ...state, pluginId: null, fieldValues: {}, suggestOpen: false };
    case "recipes-loaded": {
      const stillOk = event.recipes.some(
        (recipe) => recipe.name === state.recipeName && recipe.validation === 1,
      );
      return { ...state, recipes: event.recipes, recipeName: stillOk ? state.recipeName : null };
    }
    case "select-recipe": {
      const recipe = state.recipes.find((item) => item.name === event.name);
      if (!recipe || recipe.validation !== 1) return state;
      return {
        ...state,
        recipeName: recipe.name,
        pluginId: null,
        fieldValues: {},
        suggestOpen: false,
      };
    }
    case "deselect-recipe":
      return { ...state, recipeName: null };
    case "field":
      return { ...state, fieldValues: { ...state.fieldValues, [event.id]: event.value } };
    case "query":
      return { ...state, query: event.value, suggestOpen: event.suggestOpen };
    case "suggestions":
      return { ...state, suggestOpen: event.open };
    case "send": {
      const text = event.text.trim();
      const command = text.match(/^\/image\s+name\s*:\s*(.+)$/i);
      const plugin = command ? pluginById("image") : pluginById(state.pluginId);
      const name = command ? command[1].trim() : String(state.fieldValues.name ?? "").trim();
      if ((!text && !plugin) || (plugin?.id === "image" && !name)) return state;
      const id = state.activeId ?? `chat-${event.sequence}`;
      const user: Message = {
        role: "user",
        text: command ? `画像を追加: ${name}` : text || `画像を追加: ${name}`,
        pluginId: plugin?.id ?? null,
      };
      const response: Message =
        plugin?.id === "image"
          ? { role: "assistant", kind: "image-input", pluginId: "image", name }
          : plugin?.id === "research"
            ? {
                role: "assistant",
                kind: "research",
                pluginId: "research",
                text,
                fields: { ...state.fieldValues },
              }
            : normalResponse(text);
      return {
        ...withThread(state, id, [...(state.drafts[id] ?? []), user, response]),
        activeId: id,
        pluginId: null,
        recipeName: null,
        fieldValues: {},
        query: "",
        suggestOpen: false,
        view: "chat",
      };
    }
    case "image-file": {
      if (!state.activeId) return state;
      const messages = currentMessages(state).map((message, index): Message =>
        index === event.index && message.role === "assistant" && message.kind === "image-input"
          ? { ...message, fileName: event.fileName, previewUrl: event.previewUrl }
          : message,
      );
      return withThread(state, state.activeId, messages);
    }
    case "theme":
      return { ...state, theme: event.theme };
  }
};
