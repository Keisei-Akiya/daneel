import type { FieldValue, Plugin } from "@/modules/plugin/client";

export type Message =
  | { role: "user"; text: string; pluginId: Plugin["id"] | null }
  | { role: "assistant"; kind: "text"; text: string }
  | { role: "assistant"; kind: "recipe-choice"; text: string }
  | { role: "assistant"; kind: "profile"; text: string }
  | { role: "assistant"; kind: "recipe-run"; recipeName: string; text: string }
  | { role: "assistant"; kind: "recipe-job"; recipeName: string; jobId: string }
  | {
      role: "assistant";
      kind: "research";
      pluginId: "research";
      text: string;
      fields: Record<string, FieldValue>;
    };
export type Drafts = Record<string, Message[]>;

export const titleFor = (messages: Message[]): string => {
  const text = messages.find((message) => message.role === "user")?.text ?? "新しい会話";
  return text.length > 34 ? `${text.slice(0, 34)}…` : text;
};
export const normalResponse = (text: string): Message => ({
  role: "assistant",
  kind: "text",
  text: `「${text}」についてですね。`,
});
