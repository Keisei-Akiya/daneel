import type { Job } from "@/modules/job/domain";

export const toJobView = (job: Pick<Job, "id" | "status" | "error">, hasArtifact: boolean) => ({
  id: job.id,
  status: job.status,
  error: job.error,
  imageUrl: job.status === "done" && hasArtifact ? `/api/artifacts/${job.id}/result.png` : null,
  deleted: job.status === "done" && !hasArtifact,
});
