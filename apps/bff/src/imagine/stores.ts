import type { Job, JobStore, ArtifactStore } from "@daneel/backend";
import type { JobId, JobKind, JobStatus } from "@daneel/contracts";
import { db, eq } from "void/db";
import { storage } from "void/storage";
import { jobs } from "@schema";

// Mapping rows to Jobs trusts the schema: only this module writes them.
const toJob = (row: typeof jobs.$inferSelect): Job => ({
  id: row.id as JobId,
  kind: row.kind as JobKind,
  status: row.status as JobStatus,
  createdAt: row.createdAt,
  input: JSON.parse(row.input) as unknown,
  ...(row.error === null ? {} : { error: row.error }),
});

export const d1JobStore: JobStore = {
  async save(job) {
    const row = {
      id: job.id,
      kind: job.kind,
      status: job.status,
      input: JSON.stringify(job.input),
      error: job.error ?? null,
      createdAt: job.createdAt,
    };
    await db.insert(jobs).values(row).onConflictDoUpdate({ target: jobs.id, set: row });
  },
  async find(id) {
    const [row] = await db.select().from(jobs).where(eq(jobs.id, id)).limit(1);
    return row ? toJob(row) : undefined;
  },
};

const keyOf = (id: JobId): string => `artifacts/${id}`;

export const r2ArtifactStore: ArtifactStore = {
  async put(jobId, bytes, contentType) {
    await storage.put(keyOf(jobId), bytes, { httpMetadata: { contentType } });
  },
  async get(jobId) {
    const object = await storage.get(keyOf(jobId));
    if (!object) return undefined;
    return {
      bytes: new Uint8Array(await object.arrayBuffer()),
      contentType: object.httpMetadata?.contentType ?? "application/octet-stream",
    };
  },
};
