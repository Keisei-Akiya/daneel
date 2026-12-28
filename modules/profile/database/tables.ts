import { text } from "drizzle-orm/sqlite-core";
import { defineTable } from "@/platform/database/columns";

export const profiles = defineTable("profiles", {
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  mediaType: text("media_type").notNull(),
  storageKey: text("storage_key").notNull().unique(),
});
