import { env } from "cloudflare:workers";
import { Hono } from "hono";
import { v7 as uuidv7 } from "uuid";
import { putArtifact } from "@/modules/artifact/server";
import { findRecipeRow } from "@/modules/imagine/server";
import { insertJob } from "@/modules/job/database/queries";
import { createJob } from "./handler";

const readForm = async (req: { formData(): Promise<FormData> }) => {
  const form = await req.formData().catch(() => undefined);
  const recipeName = form?.get("recipeName");
  const text = form?.get("text");
  if (!form || typeof recipeName !== "string" || typeof text !== "string") return undefined;
  const files = [...form.entries()].flatMap(([name, value]) =>
    typeof value === "string" ? [] : [[name, value] as const],
  );
  const images = Object.fromEntries(
    await Promise.all(files.map(async ([name, file]) => [name, await file.arrayBuffer()] as const)),
  );
  return { recipeName, text, images };
};

export const createJobRoutes = new Hono().post("/jobs", async (c) => {
  const request = await readForm(c.req);
  if (!request) return c.json({ error: "invalid-request" }, 400);
  const result = await createJob(
    {
      loadRecipe: findRecipeRow,
      putImage: (uploadId, slot, body) =>
        putArtifact({ jobId: uploadId, name: `${slot}.png` }, body, "image/png"),
      insertJob,
      enqueue: async (jobId) => {
        await env.GENERATE.create({ id: jobId, params: { jobId } });
      },
      newUploadId: () => uuidv7(),
      newSeed: () => crypto.getRandomValues(new Uint32Array(1))[0],
    },
    request,
  );
  if (!result.ok)
    return c.json({ error: result.reason }, result.reason === "recipe-not-found" ? 404 : 400);
  return c.json({ jobId: result.jobId }, 202);
});
