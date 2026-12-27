import { isTerminal, MAX_JOB_ATTEMPTS, transitionJob } from "@/modules/job/domain";
import { processJob, type ProcessJobPorts } from "./handler";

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
