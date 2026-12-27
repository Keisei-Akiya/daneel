import type { Job } from "@/modules/job/domain";

export const toJobView = (job: Pick<Job, "id" | "status" | "error">) => ({
  id: job.id,
  status: job.status,
  error: job.error,
  imageUrl: job.status === "done" ? `/api/artifacts/${job.id}/result.png` : null,
});
