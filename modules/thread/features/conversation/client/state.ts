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
  | { type: "recipe-deleted"; threadId: string; index: number; recipeName: string }
  | { type: "recipe-delete-cancelled"; index: number; recipeName: string }
  | { type: "recipe-saved"; threadId: string; index: number; recipeName: string }
  | { type: "job-started"; threadId: string; index: number; jobId: string }
  | {
      type: "profile-categories-loaded";
      threadId: string;
      index: number;
      categories: ProfileCategoryItem[];
    }
  | {
      type: "profile-list-loaded";
      threadId: string;
      index: number;
      categoryId: string | null;
      categoryName: string;
      profiles: ProfileCardItem[];
    }
  | { type: "profile-picked"; threadId: string; pick: ImagePick; profileId: string }
  | { type: "profile-create-requested"; index: number }
  | { type: "profile-artifact-selected"; index: number; imageUrl?: string }
  | { type: "profile-from-artifact"; threadId: string; imageUrl: string }
  | { type: "profile-created"; threadId: string; index: number; profile: ProfileCardItem }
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

const isLatest = (messages: readonly Message[], index: number): boolean =>
  index === messages.length - 1;
const latestAt = (state: State, index: number): Message | undefined => {
  const messages = currentMessages(state);
  return isLatest(messages, index) ? messages[index] : undefined;
};
const recordAfter = (state: State, threadId: string, index: number, results: Message[]): State => {
  const messages = state.drafts[threadId] ?? [];
  if (!messages[index]) return state;
  return withThread(state, threadId, messages.toSpliced(index + 1, 0, ...results));
};
const choiceText = (messages: readonly Message[], before: number): string => {
  const asked = messages
    .slice(0, before)
    .findLast((message) => message.role === "assistant" && message.kind === "recipe-choice");
  return asked && "text" in asked ? asked.text : "";
};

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
        const message = latestAt(state, event.index);
        const recipe = state.recipes.find((item) => item.name === event.recipeName);
        if (!state.activeId || recipe?.validation !== 1) return state;
        if (message?.role !== "assistant" || message.kind !== "recipe-choice") return state;
        return recordAfter(state, state.activeId, event.index, [
          { role: "assistant", kind: "recipe-run", recipeName: recipe.name, text: message.text },
        ]);
      }
      case "edit-recipe": {
        const message = latestAt(state, event.index);
        if (!state.activeId) return state;
        if (message?.role !== "assistant" || message.kind !== "recipe-choice") return state;
        return recordAfter(state, state.activeId, event.index, [
          { role: "assistant", kind: "recipe-edit", recipeName: event.recipeName },
        ]);
      }
      case "request-recipe-delete": {
        const message = latestAt(state, event.index);
        if (!state.activeId) return state;
        if (message?.role !== "assistant" || message.kind !== "recipe-edit") return state;
        return recordAfter(state, state.activeId, event.index, [
          { role: "assistant", kind: "recipe-delete-confirm", recipeName: event.recipeName },
        ]);
      }
      case "recipe-delete-cancelled": {
        const message = latestAt(state, event.index);
        if (!state.activeId) return state;
        if (message?.role !== "assistant" || message.kind !== "recipe-delete-confirm") return state;
        const text = choiceText(currentMessages(state), event.index);
        return recordAfter(state, state.activeId, event.index, [
          { role: "assistant", kind: "recipe-delete-cancelled", recipeName: event.recipeName },
          { role: "assistant", kind: "recipe-choice", text },
        ]);
      }
      case "recipe-deleted": {
        const messages = state.drafts[event.threadId] ?? [];
        const confirm = messages[event.index];
        if (confirm?.role !== "assistant" || confirm.kind !== "recipe-delete-confirm") return state;
        const text = choiceText(messages, event.index);
        return recordAfter(state, event.threadId, event.index, [
          { role: "assistant", kind: "recipe-deleted", recipeName: event.recipeName, text },
          ...(isLatest(messages, event.index)
            ? [{ role: "assistant" as const, kind: "recipe-choice" as const, text }]
            : []),
        ]);
      }
      case "recipe-saved": {
        const messages = state.drafts[event.threadId] ?? [];
        const editing = messages[event.index];
        if (editing?.role !== "assistant" || editing.kind !== "recipe-edit") return state;
        const text = choiceText(messages, event.index);
        return recordAfter(state, event.threadId, event.index, [
          { role: "assistant", kind: "recipe-saved", recipeName: event.recipeName, text },
          ...(isLatest(messages, event.index)
            ? [{ role: "assistant" as const, kind: "recipe-choice" as const, text }]
            : []),
        ]);
      }
      case "job-started": {
        const run = state.drafts[event.threadId]?.[event.index];
        if (run?.role !== "assistant" || run.kind !== "recipe-run") return state;
        return recordAfter(state, event.threadId, event.index, [
          { role: "assistant", kind: "recipe-job", recipeName: run.recipeName, jobId: event.jobId },
        ]);
      }
      case "profile-categories-loaded":
        return recordAfter(state, event.threadId, event.index, [
          { role: "assistant", kind: "profile-categories", categories: event.categories },
        ]);
      case "profile-list-loaded":
        return recordAfter(state, event.threadId, event.index, [
          {
            role: "assistant",
            kind: "profile-list",
            categoryId: event.categoryId,
            categoryName: event.categoryName,
            profiles: event.profiles,
          },
        ]);
      case "profile-create-requested": {
        const message = latestAt(state, event.index);
        if (!state.activeId) return state;
        if (message?.role !== "assistant" || message.kind !== "profile-menu") return state;
        return recordAfter(state, state.activeId, event.index, [
          { role: "assistant", kind: "profile-upload" },
        ]);
      }
      case "profile-artifact-selected": {
        const message = latestAt(state, event.index);
        if (!state.activeId) return state;
        if (message?.role !== "assistant" || message.kind !== "profile-upload") return state;
        return withThread(
          state,
          state.activeId,
          currentMessages(state).with(event.index, {
            ...message,
            artifactImageUrl: event.imageUrl,
          }),
        );
      }
      case "profile-from-artifact":
        return withThread(state, event.threadId, [
          { role: "user", text: "プロファイルを作成", pluginId: null },
          { role: "assistant", kind: "profile-upload", artifactImageUrl: event.imageUrl },
        ]);
      case "profile-created":
        return recordAfter(state, event.threadId, event.index, [
          { role: "assistant", kind: "profile-created", profile: event.profile },
        ]);
      case "profile-picked": {
        const messages = state.drafts[event.threadId] ?? [];
        const { index, slot, images } = event.pick;
        const run = messages[index];
        if (!isLatest(messages, index)) return state;
        if (run?.role !== "assistant" || run.kind !== "recipe-run") return state;
        const url = `/api/profiles/${event.profileId}/image`;
        return withThread(
          state,
          event.threadId,
          messages.with(index, { ...run, images: { ...images, [slot]: { kind: "profile", url } } }),
        );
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
