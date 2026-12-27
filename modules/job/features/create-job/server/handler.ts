import { parseRecipe } from "@/packages/contracts/recipe";
import type { Job } from "@/modules/job/domain";

export type CreateJobPorts = {
  loadRecipe(name: string): Promise<{ body: string; validation: number } | undefined>;
  insertJob(job: Pick<Job, "kind" | "recipeSnapshot" | "input">): Promise<string>;
  enqueue(jobId: string): Promise<void>;
};

export const createJob = async (
  ports: CreateJobPorts,
  request: { recipeName: string; input: Record<string, unknown> },
) => {
  const row = await ports.loadRecipe(request.recipeName);
  if (!row || row.validation !== 1)
    return { ok: false as const, reason: "recipe-not-found" as const };
  let parsed: unknown;
  try {
    parsed = JSON.parse(row.body);
  } catch {
    return { ok: false as const, reason: "invalid-recipe" as const };
  }
  const recipe = parseRecipe(parsed);
  if (!recipe.success) return { ok: false as const, reason: "invalid-recipe" as const };
  const id = await ports.insertJob({
    kind: "imagine",
    recipeSnapshot: JSON.stringify(recipe.output),
    input: JSON.stringify(request.input),
  });
  await ports.enqueue(id);
  return { ok: true as const, jobId: id };
};
