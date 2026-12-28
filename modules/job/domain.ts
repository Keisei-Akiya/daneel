import type { RecipeModel } from "@/packages/contracts/recipe";

export const JOB_KINDS = ["reply", "imagine"] as const;

export const JOB_STATUSES = ["pending", "running", "done", "failed"] as const;
export const MAX_JOB_ATTEMPTS = 5;

export type Job = {
  id: string;
  kind: (typeof JOB_KINDS)[number];
  status: (typeof JOB_STATUSES)[number];
  error: string | null;
  recipeSnapshot: string;
  input: string;
  attempts: number;
};

export type JobEvent =
  | { type: "start"; attempts: number }
  | { type: "succeed" }
  | { type: "fail"; error: string };

export const transitionJob = (job: Job, event: JobEvent): Job => {
  if (job.status === "done" || job.status === "failed") return job;
  if (event.type === "start")
    return {
      ...job,
      status: "running",
      error: null,
      attempts: Math.max(job.attempts, event.attempts),
    };
  if (event.type === "succeed") return { ...job, status: "done", error: null };
  return { ...job, status: "failed", error: event.error };
};

export const isTerminal = (job: Job) => job.status === "done" || job.status === "failed";

export type RecipeWorkflow = {
  nodes: { id: string; type: string; inputs: Record<string, unknown> }[];
  output: { node: string; output: string };
};

export const workflowForInput = (
  workflow: RecipeWorkflow,
  input: Record<string, unknown>,
  models: RecipeModel[] = [],
) => ({
  ...workflow,
  models,
  nodes: workflow.nodes.map((node) =>
    node.id === workflow.output.node ? { ...node, inputs: { ...node.inputs, ...input } } : node,
  ),
});
