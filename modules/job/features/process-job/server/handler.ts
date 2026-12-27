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
  loadImage(key: string): Promise<ArrayBuffer | undefined>;
  putArtifact(
    ref: { jobId: string; name: string },
    body: ArrayBuffer,
    contentType: string,
  ): Promise<string>;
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
  const resolved = await resolveImages(ports, input as Record<string, unknown>);
  if (!resolved) {
    await ports.saveJob(transitionJob(running, { type: "fail", error: "input image is missing" }));
    return "failed" as const;
  }
  const result = await ports.runModal(workflowForInput(recipe.output.workflow, resolved));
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
