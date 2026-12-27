import { MAX_JOB_ATTEMPTS } from "@/modules/job/domain";
import { generateImage, recordFailure, recordResult, type ProcessJobPorts } from "./handler";

type StepConfig = {
  retries: { limit: number; delay: "15 seconds"; backoff: "constant" };
  timeout: "15 minutes";
};

export type StepRunner = <T extends Rpc.Serializable<T>>(
  name: string,
  config: StepConfig,
  work: () => Promise<T>,
) => Promise<T>;

const config: StepConfig = {
  retries: { limit: MAX_JOB_ATTEMPTS, delay: "15 seconds", backoff: "constant" },
  timeout: "15 minutes",
};

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : "job processing failed";

export const runGeneration = async (ports: ProcessJobPorts, step: StepRunner, jobId: string) => {
  const fail = (error: string) =>
    step("record failure", config, async () => {
      await recordFailure(ports, jobId, error);
      return error;
    });
  try {
    const result = await step("generate", config, () => generateImage(ports, jobId));
    if (result.status === "failed") await fail(result.error);
    if (result.status === "generated")
      await step("record result", config, async () => {
        await recordResult(ports, jobId, result.storageKey);
        return result.storageKey;
      });
  } catch (error) {
    await fail(messageOf(error));
  }
};
