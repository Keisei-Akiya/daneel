import { parseRecipe } from "@/packages/contracts/recipe";
import type { Job } from "@/modules/job/domain";
import { composePrompt, imagesMatchSlots } from "./rules";

export type CreateJobPorts = {
  loadRecipe(name: string): Promise<{ body: string; validation: number } | undefined>;
  putImage(uploadId: string, slot: string, body: ArrayBuffer): Promise<string>;
  insertJob(job: Pick<Job, "kind" | "recipeSnapshot" | "input">): Promise<string>;
  enqueue(jobId: string): Promise<void>;
  newUploadId(): string;
  newSeed(): number;
};

export type CreateJobRequest = {
  recipeName: string;
  text: string;
  images: Record<string, ArrayBuffer>;
};

const reject = <R extends string>(reason: R) => ({ ok: false as const, reason });

export const createJob = async (ports: CreateJobPorts, request: CreateJobRequest) => {
  const row = await ports.loadRecipe(request.recipeName);
  if (!row || row.validation !== 1) return reject("recipe-not-found");
  let parsed: unknown;
  try {
    parsed = JSON.parse(row.body);
  } catch {
    return reject("invalid-recipe");
  }
  const recipe = parseRecipe(parsed);
  if (!recipe.success) return reject("invalid-recipe");
  const prompt = composePrompt(recipe.output.promptTemplate, request.text);
  if (!prompt) return reject("invalid-prompt");
  if (!imagesMatchSlots(recipe.output.slots, request.images)) return reject("invalid-images");
  const uploadId = ports.newUploadId();
  const stored = await Promise.all(
    recipe.output.slots
      .filter((slot) => slot.name in request.images)
      .map(async (slot) => [
        slot.name,
        await ports.putImage(uploadId, slot.name, request.images[slot.name]),
      ]),
  );
  const images = stored.length ? { images: Object.fromEntries(stored) } : {};
  const id = await ports.insertJob({
    kind: "imagine",
    recipeSnapshot: JSON.stringify(recipe.output),
    input: JSON.stringify({ prompt, seed: ports.newSeed(), ...images }),
  });
  await ports.enqueue(id);
  return { ok: true as const, jobId: id };
};
