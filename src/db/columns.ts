import { v7 as uuidv7 } from "uuid";
import { sql } from "void/db";
import { text } from "void/schema-d1";

const now = sql`(datetime('now'))`;

export const baseColumns = {
  id: text("id").primaryKey().$defaultFn(uuidv7),
  createdAt: text("created_at").notNull().default(now),
  updatedAt: text("updated_at")
    .notNull()
    .default(now)
    .$onUpdateFn(() => new Date().toISOString()),
};
