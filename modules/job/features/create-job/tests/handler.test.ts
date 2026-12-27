import { expect, test } from "bun:test";
import type { Job } from "@/modules/job/domain";
import { createJob } from "@/modules/job/features/create-job/server/handler";

const recipe = {
  name: "fixture",
  workflow: {
    nodes: [{ id: "image", type: "text_to_image", inputs: { prompt: "base" } }],
    output: { node: "image", output: "image" },
  },
  promptTemplate: "{{prompt}}",
  slots: [],
  ui: { fields: [] },
};

test("createJob snapshots the validated recipe before same-name overwrite", async () => {
  let current = JSON.stringify(recipe);
  let inserted: Pick<Job, "kind" | "recipeSnapshot" | "input"> | undefined;
  const result = await createJob(
    {
      loadRecipe: async () => ({ body: current, validation: 1 }),
      insertJob: async (job) => {
        inserted = job;
        return "job-1";
      },
      enqueue: async () => {},
    },
    { recipeName: "fixture", input: { prompt: "snapshot" } },
  );
  current = JSON.stringify({ ...recipe, promptTemplate: "overwritten" });
  expect(result).toEqual({ ok: true, jobId: "job-1" });
  expect(JSON.parse(inserted?.recipeSnapshot ?? "{}").promptTemplate).toBe("{{prompt}}");
  expect(current).toContain("overwritten");
});
