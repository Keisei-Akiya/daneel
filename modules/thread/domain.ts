import type { ImagePick, SlotImages } from "@/modules/imagine/client";
import type { ProfileCategoryItem, ProfileCardItem } from "@/modules/profile/client";
import type { FieldValue, Plugin } from "@/modules/plugin/client";

export type Message =
  | { role: "user"; text: string; pluginId: Plugin["id"] | null }
  | { role: "assistant"; kind: "text"; text: string }
  | { role: "assistant"; kind: "recipe-choice"; text: string }
  | { role: "assistant"; kind: "recipe-edit"; recipeName: string | null }
  | { role: "assistant"; kind: "recipe-delete-confirm"; recipeName: string }
  | { role: "assistant"; kind: "recipe-deleted"; recipeName: string; text: string }
  | { role: "assistant"; kind: "recipe-delete-cancelled"; recipeName: string }
  | { role: "assistant"; kind: "recipe-saved"; recipeName: string; text: string }
  | { role: "assistant"; kind: "profile-menu" }
  | {
      role: "assistant";
      kind: "profile-categories";
      categories: ProfileCategoryItem[];
      pick?: ImagePick | undefined;
    }
  | {
      role: "assistant";
      kind: "profile-list";
      categoryId: string | null;
      categoryName: string;
      profiles: ProfileCardItem[];
      pick?: ImagePick | undefined;
    }
  | { role: "assistant"; kind: "profile-upload" }
  | { role: "assistant"; kind: "profile-created"; profile: ProfileCardItem }
  | {
      role: "assistant";
      kind: "recipe-run";
      recipeName: string;
      text: string;
      images?: SlotImages | undefined;
    }
  | { role: "assistant"; kind: "recipe-job"; recipeName: string; jobId: string }
  | {
      role: "assistant";
      kind: "research";
      pluginId: "research";
      text: string;
      fields: Record<string, FieldValue>;
    };
export type Drafts = Record<string, Message[]>;

export type Titles = Record<string, string>;

const MAX_TITLE = 100;

export const normalizeTitle = (text: string): string =>
  text.replace(/\s+/g, " ").trim().slice(0, MAX_TITLE);

export const titleFor = (messages: Message[], renamed?: string): string => {
  const text = renamed ?? messages.find((message) => message.role === "user")?.text ?? "新しい会話";
  return text.length > 34 ? `${text.slice(0, 34)}…` : text;
};
export const normalResponse = (text: string): Message => ({
  role: "assistant",
  kind: "text",
  text: `「${text}」についてですね。`,
});
