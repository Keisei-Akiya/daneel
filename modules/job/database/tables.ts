import { integer, text } from "drizzle-orm/sqlite-core";
import { defineTable, oneOf } from "@/platform/database/columns";
import { JOB_KINDS, JOB_STATUSES } from "@/modules/job/domain";

export const jobs = defineTable(
  "jobs",
  {
    kind: text("kind", { enum: JOB_KINDS }).notNull(),
    status: text("status", { enum: JOB_STATUSES }).notNull().default("pending"),
    error: text("error"),
    recipeSnapshot: text("recipe_snapshot").notNull(),
    input: text("input").notNull(),
    attempts: integer("attempts").notNull().default(0),
  },
  (t) => [
    oneOf("jobs_kind_check", t.kind, JOB_KINDS),
    oneOf("jobs_status_check", t.status, JOB_STATUSES),
  ],
);

export const artifacts = defineTable("artifacts", {
  jobId: text("job_id")
    .notNull()
    .references(() => jobs.id),
  mediaType: text("media_type").notNull(),
  storageKey: text("storage_key").notNull(),
});
