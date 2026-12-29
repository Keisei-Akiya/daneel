import { and, desc, eq, lt } from "drizzle-orm";
import { db } from "@/platform/database/client";
import { artifacts, jobs } from "./tables";
import type { Job } from "@/modules/job/domain";

export type NewJob = Pick<Job, "kind" | "recipeSnapshot" | "input"> & { id?: string };

export const insertJob = async (job: NewJob) => {
  const [row] = await db()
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
  const [row] = await db().select().from(jobs).where(eq(jobs.id, id));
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
  await db()
    .update(jobs)
    .set({ status: job.status, error: job.error, attempts: job.attempts })
    .where(eq(jobs.id, job.id));
};

export const listDoneArtifacts = (limit: number, before?: string) =>
  db()
    .select({ id: artifacts.id, jobId: artifacts.jobId, storageKey: artifacts.storageKey })
    .from(artifacts)
    .innerJoin(jobs, eq(artifacts.jobId, jobs.id))
    .where(and(eq(jobs.status, "done"), before ? lt(artifacts.id, before) : undefined))
    .orderBy(desc(artifacts.id))
    .limit(limit);

export const listArtifactKeys = async (jobId: string) =>
  (
    await db()
      .select({ storageKey: artifacts.storageKey })
      .from(artifacts)
      .where(eq(artifacts.jobId, jobId))
  ).map((record) => record.storageKey);

export const deleteArtifactRecords = async (jobId: string) => {
  await db().delete(artifacts).where(eq(artifacts.jobId, jobId));
};

export const saveArtifactRecord = async (jobId: string, mediaType: string, storageKey: string) => {
  const saved = await db()
    .select({ jobId: artifacts.jobId })
    .from(artifacts)
    .where(eq(artifacts.storageKey, storageKey));
  if (saved.length) return;
  await db().insert(artifacts).values({ jobId, mediaType, storageKey });
};
