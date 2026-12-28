import { v7 as uuidv7 } from "uuid";
import { sql } from "drizzle-orm";
import { check, sqliteTable, text } from "drizzle-orm/sqlite-core";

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

export const defineTable = <N extends string, T extends Record<string, any>>(
  name: N,
  columns: Own<T>,
  extra?: (table: any) => any[],
) => sqliteTable(name, { ...baseColumns, ...columns } as typeof baseColumns & T, extra);

export const defineJoinTable = <N extends string, T extends Record<string, any>>(
  name: N,
  columns: T,
  extra?: (table: any) => any[],
) => sqliteTable(name, columns, extra);

export const oneOf = (name: string, column: unknown, values: readonly string[]) =>
  check(
    name,
    sql`${column} IN (${sql.raw(values.map((v) => `'${v.replaceAll("'", "''")}'`).join(", "))})`,
  );
