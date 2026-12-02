export type JobId = string & { readonly __brand: "JobId" };
export type JobKind = "imagine";
export type JobStatus = "pending" | "running" | "done" | "failed";

/** Sampler progress reported while a Job runs. Never persisted. */
export type JobProgress = Readonly<{ step: number; max: number }>;

/** What the API shows for a Job. Inputs (prompt, images) are never part of it. */
export type JobView = Readonly<{
  id: JobId;
  kind: JobKind;
  status: JobStatus;
  createdAt: string;
  error?: string;
  progress?: JobProgress;
}>;
