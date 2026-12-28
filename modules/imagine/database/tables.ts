import { sql } from "drizzle-orm";
import { check, integer, text } from "drizzle-orm/sqlite-core";
import { defineTable } from "@/platform/database/columns";
import { INVALID, VALID } from "@/packages/contracts/recipe";

export const recipes = defineTable(
  "recipes",
  {
    name: text("name").notNull().unique(),
    body: text("body").notNull(),
    validation: integer("validation").notNull().default(VALID),
  },
  () => [check("recipes_validation_check", sql.raw(`"validation" IN (${INVALID}, ${VALID})`))],
);
