import { parseRecipe } from "@/packages/contracts/recipe";
import type { ModalResult } from "@/platform/modal";
import {
  isTerminal,
  MAX_JOB_ATTEMPTS,
  transitionJob,
  workflowForInput,
  type Job,
} from "@/modules/job/domain";

export type ProcessJobPorts = {
  loadJob(id: string): Promise<Job | undefined>;
  saveJob(job: Job): Promise<void>;
  runModal(workflow: unknown): Promise<ModalResult>;
  putArtifact(
    ref: { jobId: string; name: string },
    body: ArrayBuffer,
    contentType: string,
  ): Promise<string>;
  saveArtifact(jobId: string, mediaType: string, storageKey: string): Promise<void>;
};

export const processJob = async (
  ports: ProcessJobPorts,
  jobId: string,
  deliveryAttempt: number,
  maxAttempts = MAX_JOB_ATTEMPTS,
) => {
  const job = await ports.loadJob(jobId);
  if (!job || isTerminal(job)) return "skipped" as const;
  const running = transitionJob(job, { type: "start", attempts: deliveryAttempt });
  await ports.saveJob(running);
  let snapshot: unknown;
  let input: unknown;
  try {
    snapshot = JSON.parse(running.recipeSnapshot);
    input = JSON.parse(running.input);
  } catch {
    await ports.saveJob(transitionJob(running, { type: "fail", error: "job data is invalid" }));
    return "failed" as const;
  }
  const recipe = parseRecipe(snapshot);
  if (!recipe.success || !input || typeof input !== "object" || Array.isArray(input)) {
    await ports.saveJob(transitionJob(running, { type: "fail", error: "job data is invalid" }));
    return "failed" as const;
  }
  const result = await ports.runModal(
    workflowForInput(recipe.output.workflow, input as Record<string, unknown>),
  );
  if (!result.ok) {
    if (result.classification === "permanent" || deliveryAttempt >= maxAttempts) {
      await ports.saveJob(transitionJob(running, { type: "fail", error: result.error }));
      return "failed" as const;
    }
    await ports.saveJob({ ...running, error: result.error });
    return "retry" as const;
  }
  const storageKey = await ports.putArtifact(
    { jobId, name: "result.png" },
    result.bytes,
    "image/png",
  );
  await ports.saveArtifact(jobId, "image/png", storageKey);
  await ports.saveJob(transitionJob(running, { type: "succeed" }));
  return "done" as const;
};

export type JobQueueMessage = {
  body: { jobId: string };
  attempts: number;
  ack(): void;
  retry(options: { delaySeconds: number }): void;
};

export type ProcessJobQueuePorts = ProcessJobPorts & {
  retryDelay: number;
};

export const processJobQueue = async (ports: ProcessJobQueuePorts, messages: JobQueueMessage[]) => {
  for (const message of messages) {
    try {
      const outcome = await processJob(
        ports,
        message.body.jobId,
        message.attempts,
        MAX_JOB_ATTEMPTS + 1,
      );
      if (outcome === "retry") message.retry({ delaySeconds: ports.retryDelay });
      else message.ack();
    } catch (error) {
      if (message.attempts >= MAX_JOB_ATTEMPTS + 1) {
        try {
          const job = await ports.loadJob(message.body.jobId);
          if (job && !isTerminal(job)) {
            await ports.saveJob(
              transitionJob(job, {
                type: "fail",
                error: error instanceof Error ? error.message : "job processing failed",
              }),
            );
          }
          message.ack();
        } catch {
          message.retry({ delaySeconds: ports.retryDelay });
        }
      } else {
        message.retry({ delaySeconds: ports.retryDelay });
      }
    }
  }
};
