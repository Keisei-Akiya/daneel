import type { JobId } from "@daneel/contracts";
import type { Job } from "./job.ts";

/** Where Job state lives. ADR 0022 puts it in D1; the adapter belongs to the bff. */
export type JobStore = Readonly<{
  save(job: Job): Promise<void>;
  find(id: JobId): Promise<Job | undefined>;
}>;

/** Where an Artifact's bytes live. ADR 0022 puts images in R2. */
export type ArtifactStore = Readonly<{
  put(jobId: JobId, bytes: Uint8Array, contentType: string): Promise<void>;
  get(jobId: JobId): Promise<Readonly<{ bytes: Uint8Array; contentType: string }> | undefined>;
}>;
