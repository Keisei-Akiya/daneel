import type { RecipeListItem } from "@/packages/contracts/recipe";
import type { FieldValue, Plugin } from "@/modules/plugin/client";
import { normalResponse, type Drafts, type Message } from "@/modules/thread/domain";

export type View = "chat" | "history" | "settings";
type Theme = "light" | "dark";
export type State = {
  view: View;
  theme: Theme;
  activeId: string | null;
  drafts: Drafts;
  pluginId: Plugin["id"] | null;
  recipes: readonly RecipeListItem[];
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
  | { type: "recipes-loaded"; recipes: readonly RecipeListItem[] }
  | { type: "select-recipe"; name: string }
  | { type: "deselect-recipe" }
  | { type: "field"; id: string; value: FieldValue }
  | { type: "query"; value: string; suggestOpen: boolean }
  | { type: "suggestions"; open: boolean }
  | { type: "send"; text: string; sequence: number }
  | { type: "image-file"; index: number; fileName: string; previewUrl: string }
  | { type: "theme"; theme: Theme };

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
const withThread = (state: State, id: string, messages: Message[]): State => ({
  ...state,
  drafts: { ...state.drafts, [id]: messages },
});

export const createTransition =
  ({
    fieldDefaults,
    pluginById,
  }: {
    fieldDefaults: (plugin: Plugin) => Record<string, FieldValue>;
    pluginById: (id: string | null) => Plugin | null;
  }) =>
  (state: State, event: Event): State => {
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
