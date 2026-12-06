import { v7 as uuidv7 } from "uuid";
import { sql } from "void/db";
import { sqliteTable, text, integer } from "void/schema-d1";

export const JOB_KINDS = ["reply", "imagine"] as const;
export type JobKind = (typeof JOB_KINDS)[number];

export const JOB_STATUSES = ["pending", "running", "done", "failed"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const conversations = sqliteTable("conversations", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  title: text("title").notNull().default(""),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const messages = sqliteTable("messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  conversationId: text("conversation_id")
    .notNull()
    .references(() => conversations.id),
  role: text("role").notNull(),
  content: text("content").notNull(),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

const newId = () => uuidv7();

export const jobs = sqliteTable("jobs", {
  id: text("id").primaryKey().$defaultFn(newId),
  kind: text("kind", { enum: JOB_KINDS }).notNull(),
  status: text("status", { enum: JOB_STATUSES }).notNull().default("pending"),
  resultMessageId: integer("result_message_id").references(() => messages.id),
  error: text("error"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const artifacts = sqliteTable("artifacts", {
  id: text("id").primaryKey().$defaultFn(newId),
  jobId: text("job_id")
    .notNull()
    .references(() => jobs.id),
  mediaType: text("media_type").notNull(),
  storageKey: text("storage_key").notNull(),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});
