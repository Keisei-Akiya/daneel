import { sql } from "void/db";
import { check, integer, text } from "void/schema-d1";
import { defineTable } from "@/db/columns";
import { INVALID, VALID } from "@/shared/contracts/recipe";

export const recipes = defineTable(
  "recipes",
  {
    name: text("name").notNull().unique(),
    body: text("body").notNull(),
    validation: integer("validation").notNull().default(VALID),
  },
  () => [check("recipes_validation_check", sql.raw(`"validation" IN (${INVALID}, ${VALID})`))],
);
