import { MAX_JOB_ATTEMPTS } from "@/modules/job/domain";
import {
  pollGeneration,
  recordFailure,
  recordResult,
  startGeneration,
  type Poll,
  type ProcessJobPorts,
} from "./handler";

type StepConfig = {
  retries: { limit: number; delay: "15 seconds"; backoff: "constant" };
  timeout: "15 minutes";
};

export type StepRunner = {
  do<T extends Rpc.Serializable<T>>(
    name: string,
    config: StepConfig,
    work: () => Promise<T>,
  ): Promise<T>;
  sleep(name: string, duration: "10 seconds"): Promise<void>;
};

const MAX_POLLS = 90;

const config: StepConfig = {
  retries: { limit: MAX_JOB_ATTEMPTS, delay: "15 seconds", backoff: "constant" },
  timeout: "15 minutes",
};

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : "job processing failed";

const waitForImage = async (
  ports: ProcessJobPorts,
  step: StepRunner,
  jobId: string,
  callId: string,
  attempt = 1,
): Promise<Poll> => {
  await step.sleep(`wait ${attempt}`, "10 seconds");
  const result = await step.do(`poll ${attempt}`, config, () =>
    pollGeneration(ports, jobId, callId),
  );
  if (result.status !== "pending") return result;
  return attempt < MAX_POLLS
    ? waitForImage(ports, step, jobId, callId, attempt + 1)
    : { status: "failed", error: "generation timed out" };
};

export const runGeneration = async (ports: ProcessJobPorts, step: StepRunner, jobId: string) => {
  const fail = (error: string) =>
    step.do("record failure", config, async () => {
      await recordFailure(ports, jobId, error);
      return error;
    });
  try {
    const started = await step.do("start", config, () => startGeneration(ports, jobId));
    const result =
      started.status === "started"
        ? await waitForImage(ports, step, jobId, started.callId)
        : started;
    if (result.status === "failed") await fail(result.error);
    if (result.status === "generated")
      await step.do("record result", config, async () => {
        await recordResult(ports, jobId, result.storageKey);
        return result.storageKey;
      });
  } catch (error) {
    await fail(messageOf(error));
  }
};
