import type { ImagePick } from "@/modules/imagine/client";
import type { ProfileCategoryItem, ProfileCardItem } from "@/modules/profile/client";
import type { RecipeListItem } from "@/packages/contracts/recipe";
import type { FieldValue, Plugin } from "@/modules/plugin/client";
import {
  normalizeTitle,
  normalResponse,
  type Drafts,
  type Message,
  type Titles,
} from "@/modules/thread/domain";

export type State = {
  activeId: string | null;
  drafts: Drafts;
  titles: Titles;
  pluginId: Plugin["id"] | null;
  recipes: readonly RecipeListItem[];
  fieldValues: Record<string, FieldValue>;
  query: string;
  suggestOpen: boolean;
};
export type Event =
  | { type: "new-chat" }
  | { type: "leave-thread" }
  | { type: "open-chat"; id: string }
  | { type: "select-plugin"; id: string }
  | { type: "deselect-plugin" }
  | { type: "recipes-loaded"; recipes: readonly RecipeListItem[] }
  | { type: "choose-recipe"; index: number; recipeName: string }
  | { type: "edit-recipe"; index: number; recipeName: string | null }
  | { type: "request-recipe-delete"; index: number; recipeName: string }
  | { type: "recipe-deleted"; threadId: string; recipeName: string }
  | { type: "recipe-delete-cancelled"; recipeName: string }
  | { type: "recipe-saved"; threadId: string; index: number; recipeName: string }
  | { type: "job-started"; threadId: string; index: number; jobId: string }
  | {
      type: "profile-categories-loaded";
      categories: ProfileCategoryItem[];
      pick?: ImagePick | undefined;
    }
  | {
      type: "profile-list-loaded";
      categoryId: string | null;
      categoryName: string;
      profiles: ProfileCardItem[];
      pick?: ImagePick | undefined;
    }
  | { type: "profile-picked"; pick: ImagePick; profileId: string }
  | { type: "profile-create-requested" }
  | { type: "profile-created"; profile: ProfileCardItem }
  | { type: "field"; id: string; value: FieldValue }
  | { type: "query"; value: string; suggestOpen: boolean }
  | { type: "suggestions"; open: boolean }
  | { type: "send"; text: string; threadId: string };

export const initialState = (): State => ({
  activeId: null,
  drafts: {},
  titles: {},
  pluginId: null,
  recipes: [],
  fieldValues: {},
  query: "",
  suggestOpen: false,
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
        return {
          ...initialState(),
          drafts: state.drafts,
          titles: state.titles,
          recipes: state.recipes,
        };
      case "leave-thread":
        return {
          ...initialState(),
          drafts: state.drafts,
          titles: state.titles,
          recipes: state.recipes,
          query: state.query,
        };
      case "open-chat":
        return {
          ...state,
          activeId: event.id,
          pluginId: null,
          fieldValues: {},
          query: "",
          suggestOpen: false,
        };
      case "select-plugin": {
        const plugin = pluginById(event.id);
        return {
          ...state,
          pluginId: plugin?.id ?? null,
          fieldValues: plugin ? fieldDefaults(plugin) : {},
          suggestOpen: false,
        };
      }
      case "deselect-plugin":
        return { ...state, pluginId: null, fieldValues: {}, suggestOpen: false };
      case "recipes-loaded":
        return { ...state, recipes: event.recipes };
      case "choose-recipe": {
        const message = currentMessages(state)[event.index];
        const recipe = state.recipes.find((item) => item.name === event.recipeName);
        if (!state.activeId || recipe?.validation !== 1) return state;
        if (message?.role !== "assistant" || message.kind !== "recipe-choice") return state;
        return withThread(state, state.activeId, [
          ...currentMessages(state),
          { role: "assistant", kind: "recipe-run", recipeName: recipe.name, text: message.text },
        ]);
      }
      case "edit-recipe": {
        const message = currentMessages(state)[event.index];
        if (!state.activeId) return state;
        if (message?.role !== "assistant" || message.kind !== "recipe-choice") return state;
        return withThread(state, state.activeId, [
          ...currentMessages(state),
          { role: "assistant", kind: "recipe-edit", recipeName: event.recipeName },
        ]);
      }
      case "request-recipe-delete": {
        const message = currentMessages(state)[event.index];
        if (!state.activeId) return state;
        if (message?.role !== "assistant" || message.kind !== "recipe-edit") return state;
        return withThread(state, state.activeId, [
          ...currentMessages(state),
          { role: "assistant", kind: "recipe-delete-confirm", recipeName: event.recipeName },
        ]);
      }
      case "recipe-delete-cancelled": {
        if (!state.activeId) return state;
        return withThread(state, state.activeId, [
          ...currentMessages(state),
          { role: "assistant", kind: "recipe-delete-cancelled", recipeName: event.recipeName },
        ]);
      }
      case "recipe-deleted": {
        const messages = state.drafts[event.threadId] ?? [];
        const text = messages.findLast(
          (message) => message.role === "assistant" && message.kind === "recipe-choice",
        );
        return withThread(state, event.threadId, [
          ...messages,
          {
            role: "assistant",
            kind: "recipe-deleted",
            recipeName: event.recipeName,
            text: text?.text ?? "",
          },
          { role: "assistant", kind: "recipe-choice", text: text?.text ?? "" },
        ]);
      }
      case "recipe-saved": {
        const messages = state.drafts[event.threadId] ?? [];
        const editing = messages[event.index];
        if (editing?.role !== "assistant" || editing.kind !== "recipe-edit") return state;
        const asked = messages
          .slice(0, event.index)
          .findLast((message) => message.role === "assistant" && message.kind === "recipe-choice");
        const text = asked && "text" in asked ? asked.text : "";
        return withThread(state, event.threadId, [
          ...messages.slice(0, event.index + 1),
          { role: "assistant", kind: "recipe-saved", recipeName: event.recipeName, text },
          ...messages.slice(event.index + 1),
          { role: "assistant", kind: "recipe-choice", text },
        ]);
      }
      case "job-started": {
        const messages = state.drafts[event.threadId] ?? [];
        const run = messages[event.index];
        if (run?.role !== "assistant" || run.kind !== "recipe-run") return state;
        return withThread(state, event.threadId, [
          ...messages.slice(0, event.index + 1),
          { role: "assistant", kind: "recipe-job", recipeName: run.recipeName, jobId: event.jobId },
          ...messages.slice(event.index + 1),
        ]);
      }
      case "profile-categories-loaded":
      case "profile-list-loaded":
      case "profile-create-requested":
      case "profile-created": {
        if (!state.activeId) return state;
        const message: Message =
          event.type === "profile-categories-loaded"
            ? {
                role: "assistant",
                kind: "profile-categories",
                categories: event.categories,
                pick: event.pick,
              }
            : event.type === "profile-list-loaded"
              ? {
                  role: "assistant",
                  kind: "profile-list",
                  categoryId: event.categoryId,
                  categoryName: event.categoryName,
                  profiles: event.profiles,
                  pick: event.pick,
                }
              : event.type === "profile-created"
                ? { role: "assistant", kind: "profile-created", profile: event.profile }
                : { role: "assistant", kind: "profile-upload" };
        return withThread(state, state.activeId, [...currentMessages(state), message]);
      }
      case "profile-picked": {
        if (!state.activeId) return state;
        const { recipeName, text, slot, images } = event.pick;
        const url = `/api/profiles/${event.profileId}/image`;
        return withThread(state, state.activeId, [
          ...currentMessages(state),
          {
            role: "assistant",
            kind: "recipe-run",
            recipeName,
            text,
            images: { ...images, [slot]: { kind: "profile", url } },
          },
        ]);
      }
      case "field":
        return { ...state, fieldValues: { ...state.fieldValues, [event.id]: event.value } };
      case "query":
        return { ...state, query: event.value, suggestOpen: event.suggestOpen };
      case "suggestions":
        return { ...state, suggestOpen: event.open };
      case "send": {
        const text = event.text.trim();
        const plugin = pluginById(state.pluginId);
        if (!text && !plugin) return state;
        if (plugin?.id === "rename") {
          const title = normalizeTitle(text);
          const threadId = state.activeId;
          if (!threadId || !title) return state;
          return {
            ...withThread(state, threadId, [
              ...currentMessages(state),
              { role: "user", text: title, pluginId: "rename" },
              { role: "assistant", kind: "text", text: `スレッド名を「${title}」に変更しました。` },
            ]),
            titles: { ...state.titles, [threadId]: title },
            pluginId: null,
            fieldValues: {},
            query: "",
            suggestOpen: false,
          };
        }
        const id = state.activeId ?? event.threadId;
        const user: Message = {
          role: "user",
          text: text || `${plugin?.name}を依頼`,
          pluginId: plugin?.id ?? null,
        };
        const response: Message =
          plugin?.id === "image"
            ? { role: "assistant", kind: "recipe-choice", text }
            : plugin?.id === "profile"
              ? { role: "assistant", kind: "profile-menu" }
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
          fieldValues: {},
          query: "",
          suggestOpen: false,
        };
      }
    }
  };
