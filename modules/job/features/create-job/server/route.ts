import { Hono } from "hono";
import { env } from "cloudflare:workers";
import { findRecipeRow } from "@/modules/imagine/server";
import { insertJob } from "@/modules/job/database/queries";
import { createJob } from "./handler";

const isCreateRequest = (
  body: unknown,
): body is { recipeName: string; input: Record<string, unknown> } =>
  !!body &&
  typeof body === "object" &&
  "recipeName" in body &&
  typeof body.recipeName === "string" &&
  "input" in body &&
  !!body.input &&
  typeof body.input === "object" &&
  !Array.isArray(body.input);

const readJson = async (req: { json(): Promise<unknown> }): Promise<unknown> => {
  try {
    return await req.json();
  } catch {
    return undefined;
  }
};

export const createJobRoutes = new Hono().post("/jobs", async (c) => {
  const body = await readJson(c.req);
  if (!isCreateRequest(body)) return c.json({ error: "invalid-request" }, 400);
  const result = await createJob(
    {
      loadRecipe: findRecipeRow,
      insertJob,
      enqueue: async (jobId) => {
        await env.JOBS.send({ jobId });
      },
    },
    { recipeName: body.recipeName, input: body.input },
  );
  if (!result.ok)
    return c.json({ error: result.reason }, result.reason === "recipe-not-found" ? 404 : 400);
  return c.json({ jobId: result.jobId }, 202);
});
