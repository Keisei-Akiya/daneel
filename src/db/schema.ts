import { v7 as uuidv7 } from "uuid";
import { sql } from "void/db";
import { sqliteTable, text } from "void/schema-d1";

export const JOB_KINDS = ["reply", "imagine"] as const;
export type JobKind = (typeof JOB_KINDS)[number];

export const JOB_STATUSES = ["pending", "running", "done", "failed"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

const newId = () => uuidv7();

export const jobs = sqliteTable("jobs", {
  id: text("id").primaryKey().$defaultFn(newId),
  kind: text("kind", { enum: JOB_KINDS }).notNull(),
  status: text("status", { enum: JOB_STATUSES }).notNull().default("pending"),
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
