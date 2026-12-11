import type { FieldValue, Plugin } from "@/frontend/domains/plugin/cores/plugin";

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
export type Drafts = Record<string, Message[]>;
