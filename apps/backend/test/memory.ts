import type { JobId, JobStatus } from "@daneel/contracts";
import type { ArtifactStore, Job, JobRunner, JobStore } from "../src/index.ts";

export const memoryStores = () => {
  const jobs = new Map<JobId, Job>();
  const blobs = new Map<JobId, { bytes: Uint8Array; contentType: string }>();
  const store: JobStore = {
    save: async (job) => void jobs.set(job.id, job),
    find: async (id) => jobs.get(id),
  };
  const artifacts: ArtifactStore = {
    put: async (id, bytes, contentType) => void blobs.set(id, { bytes, contentType }),
    get: async (id) => blobs.get(id),
  };
  return { store, artifacts, jobs };
};

export const PNG = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0]);

export const waitForStatus = async (
  runner: JobRunner,
  id: JobId,
  status: JobStatus,
): Promise<void> => {
  for (let i = 0; i < 200; i += 1) {
    if ((await runner.find(id))?.job.status === status) return;
    await new Promise((r) => setTimeout(r, 5));
  }
  throw new Error(`Job never reached ${status}`);
};
