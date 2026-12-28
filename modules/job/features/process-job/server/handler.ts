import { parseRecipe } from "@/packages/contracts/recipe";
import type { ModalPoll, ModalStart } from "@/platform/modal";
import { isTerminal, transitionJob, workflowForInput, type Job } from "@/modules/job/domain";

export type ProcessJobPorts = {
  loadJob(id: string): Promise<Job | undefined>;
  saveJob(job: Job): Promise<void>;
  startModal(workflow: unknown): Promise<ModalStart>;
  pollModal(callId: string): Promise<ModalPoll>;
  loadImage(key: string): Promise<ArrayBuffer | undefined>;
  putArtifact(
    ref: { jobId: string; name: string },
    body: ArrayBuffer,
    contentType: string,
  ): Promise<string>;
  hasArtifact(ref: { jobId: string; name: string }): Promise<string | undefined>;
  saveArtifact(jobId: string, mediaType: string, storageKey: string): Promise<void>;
};

const toBase64 = (bytes: ArrayBuffer) => {
  const view = new Uint8Array(bytes);
  const chunks = Array.from({ length: Math.ceil(view.length / 0x8000) }, (_, index) =>
    String.fromCharCode(...view.subarray(index * 0x8000, (index + 1) * 0x8000)),
  );
  return btoa(chunks.join(""));
};

const resolveImages = async (
  ports: Pick<ProcessJobPorts, "loadImage">,
  input: Record<string, unknown>,
) => {
  if (!input.images) return input;
  const entries = await Promise.all(
    Object.entries(input.images as Record<string, string>).map(async ([slot, key]) => {
      const bytes = await ports.loadImage(key);
      return bytes && ([slot, toBase64(bytes)] as const);
    }),
  );
  return entries.every((entry) => !!entry)
    ? { ...input, images: Object.fromEntries(entries) }
    : undefined;
};

export type Generation =
  | { status: "generated"; storageKey: string }
  | { status: "failed"; error: string }
  | { status: "skipped" };

export type Start = Generation | { status: "started"; callId: string };
export type Poll = Generation | { status: "pending" };

const resultOf = (jobId: string) => ({ jobId, name: "result.png" });

const failedOrThrow = (failure: { classification: "transient" | "permanent"; error: string }) => {
  if (failure.classification === "transient") throw new Error(failure.error);
  return { status: "failed" as const, error: failure.error };
};

const parseJob = (job: Job) => {
  try {
    const recipe = parseRecipe(JSON.parse(job.recipeSnapshot));
    const input: unknown = JSON.parse(job.input);
    return recipe.success && input && typeof input === "object" && !Array.isArray(input)
      ? { recipe: recipe.output, input: input as Record<string, unknown> }
      : undefined;
  } catch {
    return undefined;
  }
};

export const startGeneration = async (ports: ProcessJobPorts, jobId: string): Promise<Start> => {
  const job = await ports.loadJob(jobId);
  if (!job || isTerminal(job)) return { status: "skipped" };
  const running = transitionJob(job, { type: "start", attempts: job.attempts + 1 });
  await ports.saveJob(running);
  const stored = await ports.hasArtifact(resultOf(jobId));
  if (stored) return { status: "generated", storageKey: stored };
  const parsed = parseJob(running);
  if (!parsed) return { status: "failed", error: "job data is invalid" };
  const input = await resolveImages(ports, parsed.input);
  if (!input) return { status: "failed", error: "input image is missing" };
  const started = await ports.startModal(
    workflowForInput(parsed.recipe.workflow, input, parsed.recipe.models ?? []),
  );
  return started.ok ? { status: "started", callId: started.callId } : failedOrThrow(started);
};

export const pollGeneration = async (
  ports: ProcessJobPorts,
  jobId: string,
  callId: string,
): Promise<Poll> => {
  const result = await ports.pollModal(callId);
  if (!result.ok) return failedOrThrow(result);
  if (!result.done) return { status: "pending" };
  return {
    status: "generated",
    storageKey: await ports.putArtifact(resultOf(jobId), result.bytes, "image/png"),
  };
};

export const recordResult = async (ports: ProcessJobPorts, jobId: string, storageKey: string) => {
  const job = await ports.loadJob(jobId);
  if (!job || isTerminal(job)) return;
  await ports.saveArtifact(jobId, "image/png", storageKey);
  await ports.saveJob(transitionJob(job, { type: "succeed" }));
};

export const recordFailure = async (ports: ProcessJobPorts, jobId: string, error: string) => {
  const job = await ports.loadJob(jobId);
  if (job && !isTerminal(job)) await ports.saveJob(transitionJob(job, { type: "fail", error }));
};
