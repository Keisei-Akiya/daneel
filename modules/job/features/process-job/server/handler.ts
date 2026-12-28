import { parseRecipe } from "@/packages/contracts/recipe";
import type { ModalResult } from "@/platform/modal";
import { isTerminal, transitionJob, workflowForInput, type Job } from "@/modules/job/domain";

export type ProcessJobPorts = {
  loadJob(id: string): Promise<Job | undefined>;
  saveJob(job: Job): Promise<void>;
  runModal(workflow: unknown): Promise<ModalResult>;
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

export const generateImage = async (ports: ProcessJobPorts, jobId: string): Promise<Generation> => {
  const job = await ports.loadJob(jobId);
  if (!job || isTerminal(job)) return { status: "skipped" };
  const running = transitionJob(job, { type: "start", attempts: job.attempts + 1 });
  await ports.saveJob(running);
  const ref = { jobId, name: "result.png" };
  const stored = await ports.hasArtifact(ref);
  if (stored) return { status: "generated", storageKey: stored };
  const parsed = parseJob(running);
  if (!parsed) return { status: "failed", error: "job data is invalid" };
  const input = await resolveImages(ports, parsed.input);
  if (!input) return { status: "failed", error: "input image is missing" };
  const result = await ports.runModal(workflowForInput(parsed.recipe.workflow, input));
  if (result.ok)
    return {
      status: "generated",
      storageKey: await ports.putArtifact(ref, result.bytes, "image/png"),
    };
  if (result.classification === "permanent") return { status: "failed", error: result.error };
  throw new Error(result.error);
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
