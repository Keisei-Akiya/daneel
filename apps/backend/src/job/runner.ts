import type { JobId, JobKind, JobProgress } from "@daneel/contracts";
import { newJob, transition, type Job } from "./job.ts";
import type { ArtifactStore, JobStore } from "./ports.ts";

export const MAX_ACTIVE_AND_PENDING = 3;
export const MAX_ARTIFACT_BYTES = 8 * 1024 * 1024;

export type Artifact = Readonly<{ bytes: Uint8Array; contentType: string }>;

/** The kind-specific part of a Job: what to store as input, and how to produce the Artifact. */
export type JobWork = Readonly<{
  kind: JobKind;
  input: unknown;
  run: (report: (progress: JobProgress) => void) => Promise<Artifact>;
}>;

export type JobRunner = Readonly<{
  /**
   * Reserve a slot, then run `prepare` (parsing and validation) inside it.
   * Resolves `undefined` when full, before `prepare` runs.
   * The slot is released when the Job finishes, or at once if `prepare` throws.
   */
  admit(prepare: () => Promise<JobWork>): Promise<Job | undefined>;
  find(id: JobId): Promise<Readonly<{ job: Job; progress?: JobProgress }> | undefined>;
  readArtifact(id: JobId): Promise<Artifact | undefined>;
}>;

type Queued = Readonly<{ job: Job; run: JobWork["run"] }>;

// ponytail: queue and progress live in this process. A queue binding replaces them
// once ADR 0022's open question on async execution is settled.
export const createJobRunner = (store: JobStore, artifacts: ArtifactStore): JobRunner => {
  const progressOf = new Map<JobId, JobProgress>();
  const queue: Queued[] = [];
  let admitted = 0;
  let processing = false;

  const runOne = async ({ job: pending, run }: Queued): Promise<void> => {
    let job = transition(pending, "running");
    try {
      await store.save(job);
      const artifact = await run((progress) => progressOf.set(job.id, progress));
      if (artifact.bytes.length === 0 || artifact.bytes.length > MAX_ARTIFACT_BYTES) {
        throw new Error("The generator returned an invalid result size.");
      }
      await artifacts.put(job.id, artifact.bytes, artifact.contentType);
      job = transition(job, "done");
      await store.save(job);
    } catch {
      job = transition(job, "failed", "処理または結果の保存に失敗した。");
      try {
        await store.save(job);
      } catch {
        /* The failure is lost; the Job stays `running` in the store. */
      }
    } finally {
      progressOf.delete(job.id);
      admitted -= 1;
    }
  };

  const processQueue = async (): Promise<void> => {
    if (processing) return;
    processing = true;
    try {
      for (let next = queue.shift(); next; next = queue.shift()) await runOne(next);
    } finally {
      processing = false;
      if (queue.length > 0) void processQueue();
    }
  };

  const admit: JobRunner["admit"] = async (prepare) => {
    if (admitted >= MAX_ACTIVE_AND_PENDING) return undefined;
    admitted += 1;
    try {
      const work = await prepare();
      const job = newJob(work.kind, work.input);
      await store.save(job);
      queue.push({ job, run: work.run });
      void processQueue();
      return job;
    } catch (error) {
      admitted -= 1;
      throw error;
    }
  };

  const find: JobRunner["find"] = async (id) => {
    const job = await store.find(id);
    if (!job) return undefined;
    const progress = progressOf.get(id);
    return progress ? { job, progress } : { job };
  };

  const readArtifact: JobRunner["readArtifact"] = async (id) => {
    const job = await store.find(id);
    return job?.status === "done" ? artifacts.get(id) : undefined;
  };

  return Object.freeze({ admit, find, readArtifact });
};
