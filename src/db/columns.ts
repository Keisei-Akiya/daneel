import { v7 as uuidv7 } from "uuid";
import { sql } from "void/db";
import { sqliteTable, text } from "void/schema-d1";

const now = sql`(datetime('now'))`;

const baseColumns = {
  id: text("id").primaryKey().$defaultFn(uuidv7),
  createdAt: text("created_at").notNull().default(now),
  updatedAt: text("updated_at")
    .notNull()
    .default(now)
    .$onUpdateFn(() => new Date().toISOString()),
};

type Own<T> = T & { [K in keyof typeof baseColumns]?: never };

/** テーブルは必ずこれで定義する。共通列は自動で入り、上書きは型で拒否する。 */
export const defineTable = <N extends string, T extends Record<string, any>>(
  name: N,
  columns: Own<T>,
) => sqliteTable(name, { ...baseColumns, ...columns } as typeof baseColumns & T);
