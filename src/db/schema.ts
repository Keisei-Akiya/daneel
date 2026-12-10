import { sql } from "void/db";
import { check, integer, text } from "void/schema-d1";
import { JOB_KINDS, JOB_STATUSES } from "@/api/domains/job/cores/job";
import { INVALID, VALID } from "@/api/domains/imagine/cores/recipe-store";
import { defineTable, oneOf } from "./columns";

export const jobs = defineTable(
  "jobs",
  {
    kind: text("kind", { enum: JOB_KINDS }).notNull(),
    status: text("status", { enum: JOB_STATUSES }).notNull().default("pending"),
    error: text("error"),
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

export const recipes = defineTable(
  "recipes",
  {
    name: text("name").notNull().unique(),
    body: text("body").notNull(),
    validation: integer("validation").notNull().default(VALID),
  },
  () => [check("recipes_validation_check", sql.raw(`"validation" IN (${INVALID}, ${VALID})`))],
);
