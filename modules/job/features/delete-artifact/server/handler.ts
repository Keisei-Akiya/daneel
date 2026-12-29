import type { Job } from "@/modules/job/domain";

export type DeleteArtifactPorts = {
  loadJob(id: string): Promise<Job | undefined>;
  listKeys(jobId: string): Promise<string[]>;
  deleteStored(key: string): Promise<void>;
  deleteRecords(jobId: string): Promise<void>;
};

export const deleteArtifact = async (ports: DeleteArtifactPorts, jobId: string) => {
  const job = await ports.loadJob(jobId);
  if (!job) return "job-not-found" as const;
  if (job.status !== "done") return "job-not-done" as const;
  await Promise.all((await ports.listKeys(jobId)).map((key) => ports.deleteStored(key)));
  await ports.deleteRecords(jobId);
  return "deleted" as const;
};
