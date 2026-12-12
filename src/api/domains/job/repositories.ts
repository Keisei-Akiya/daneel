import { db, eq } from "void/db";
import { jobs } from "@schema";
import type { Job } from "./cores/job";

export type NewJob = Pick<Job, "kind" | "recipeSnapshot" | "input"> & { id?: string };

export const insertJob = async (job: NewJob) => {
  const [row] = await db
    .insert(jobs)
    .values({
      ...(job.id ? { id: job.id } : {}),
      kind: job.kind,
      recipeSnapshot: job.recipeSnapshot,
      input: job.input,
      status: "pending",
      attempts: 0,
    })
    .returning({ id: jobs.id });
  return row.id;
};

export const loadJob = async (id: string): Promise<Job | undefined> => {
  const [row] = await db.select().from(jobs).where(eq(jobs.id, id));
  return row
    ? {
        id: row.id,
        kind: row.kind,
        status: row.status,
        error: row.error,
        recipeSnapshot: row.recipeSnapshot,
        input: row.input,
        attempts: row.attempts,
      }
    : undefined;
};

export const saveJob = async (job: Job) => {
  await db
    .update(jobs)
    .set({ status: job.status, error: job.error, attempts: job.attempts })
    .where(eq(jobs.id, job.id));
};
