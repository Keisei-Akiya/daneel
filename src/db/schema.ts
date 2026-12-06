import { text } from "void/schema-d1";
import { JOB_KINDS, JOB_STATUSES } from "@/api/domains/job/cores/job";
import { defineTable } from "./columns";

export const jobs = defineTable("jobs", {
  kind: text("kind", { enum: JOB_KINDS }).notNull(),
  status: text("status", { enum: JOB_STATUSES }).notNull().default("pending"),
  error: text("error"),
});

export const artifacts = defineTable("artifacts", {
  jobId: text("job_id")
    .notNull()
    .references(() => jobs.id),
  mediaType: text("media_type").notNull(),
  storageKey: text("storage_key").notNull(),
});
