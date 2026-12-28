import { primaryKey, text } from "drizzle-orm/sqlite-core";
import { defineJoinTable, defineTable } from "@/platform/database/columns";

export const profiles = defineTable("profiles", {
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  mediaType: text("media_type").notNull(),
  storageKey: text("storage_key").notNull().unique(),
});

export const categories = defineTable("categories", {
  name: text("name").notNull().unique(),
  description: text("description").notNull().default(""),
});

export const profileCategories = defineJoinTable(
  "profile_categories",
  {
    profileId: text("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.profileId, table.categoryId] })],
);
