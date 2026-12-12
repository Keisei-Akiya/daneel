import { defineQueue } from "void";
import { processJob } from "@/api/domains/job/services/job";
import { MAX_JOB_ATTEMPTS, isTerminal, transitionJob } from "@/api/domains/job/cores/job";
import { runModal } from "@/api/domains/job/services/modal";
import { loadJob, saveJob } from "@/api/domains/job/repositories";
import { putArtifact, saveArtifactRecord } from "@/api/domains/artifact/repositories";

export const maxRetries = 5;
export const retryDelay = 15;

export default defineQueue<{ jobId: string }>(async (batch) => {
  for (const message of batch.messages) {
    try {
      const outcome = await processJob(
        { loadJob, saveJob, runModal, putArtifact, saveArtifact: saveArtifactRecord },
        message.body.jobId,
        message.attempts,
        MAX_JOB_ATTEMPTS + 1,
      );
      if (outcome === "retry") message.retry({ delaySeconds: retryDelay });
      else message.ack();
    } catch (error) {
      if (message.attempts >= MAX_JOB_ATTEMPTS + 1) {
        try {
          const job = await loadJob(message.body.jobId);
          if (job && !isTerminal(job)) {
            await saveJob(
              transitionJob(job, {
                type: "fail",
                error: error instanceof Error ? error.message : "job processing failed",
              }),
            );
          }
          message.ack();
        } catch {
          message.retry({ delaySeconds: retryDelay });
        }
      } else {
        message.retry({ delaySeconds: retryDelay });
      }
    }
  }
});
