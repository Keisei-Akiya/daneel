import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { env } from "void/env";
import { kv } from "void/kv";
import { generateChat } from "@/api";
import { checkUpload } from "@/api/domains/artifact/cores/upload-policy";
import { isAuthorized } from "@/api/domains/artifact/cores/authorize";
import { getArtifact, hasArtifact, putArtifact } from "@/api/domains/artifact/repositories";

import { listRecipeRows, markRecipeInvalid, saveRecipe } from "@/api/domains/imagine/repositories";
import { newlyInvalid, toListItems } from "@/api/domains/imagine/cores/recipe-store";
import { parseRecipe } from "@/packages/contracts/recipe";
import { toJobView } from "@/api/domains/job/cores/job-view";
import { createJob } from "@/api/domains/job/services/job";
import { insertJob, loadJob } from "@/api/domains/job/repositories";
import { findRecipeRow } from "@/api/domains/imagine/repositories";
import { queues } from "void/queues";

const MAX_RECIPE_BYTES = 256 * 1024;

export const app = new Hono()
  .basePath("/api")
  .get("/ping", (c) => c.json({ ok: true }))
  .post("/jobs", async (c) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: "invalid-request" }, 400);
    }
    if (
      !body ||
      typeof body !== "object" ||
      !("recipeName" in body) ||
      typeof body.recipeName !== "string" ||
      !("input" in body) ||
      !body.input ||
      typeof body.input !== "object" ||
      Array.isArray(body.input)
    )
      return c.json({ error: "invalid-request" }, 400);
    const result = await createJob(
      {
        loadRecipe: findRecipeRow,
        insertJob,
        enqueue: async (jobId) => {
          await queues.jobs.send({ jobId });
        },
      },
      { recipeName: body.recipeName, input: body.input as Record<string, unknown> },
    );
    if (!result.ok)
      return c.json({ error: result.reason }, result.reason === "recipe-not-found" ? 404 : 400);
    return c.json({ jobId: result.jobId }, 202);
  })
  .get("/jobs/:id", async (c) => {
    const job = await loadJob(c.req.param("id"));
    return job ? c.json(toJobView(job)) : c.json({ error: "job-not-found" }, 404);
  })
  .get("/session/:id", async (c) => c.json(await kv.get(`session:${c.req.param("id")}`)))
  .use("/artifacts/*", async (c, next) =>
    isAuthorized(c.req.header("authorization"), String(env.ARTIFACT_TOKEN ?? ""))
      ? next()
      : c.json({ error: "unauthorized" }, 401),
  )
  .put("/artifacts/:jobId/:name", async (c) => {
    const verdict = checkUpload(c.req.header("content-length"), c.req.header("content-type"));
    if (verdict !== "ok")
      return c.json(
        { error: verdict },
        verdict === "too-large" ? 413 : verdict === "length-required" ? 411 : 415,
      );
    if (await hasArtifact(c.req.param())) return c.json({ error: "already exists" }, 409);
    return c.json({
      key: await putArtifact(
        c.req.param(),
        await c.req.arrayBuffer(),
        c.req.header("content-type") ?? "",
      ),
    });
  })
  .on("HEAD", "/artifacts/:jobId/:name", async (c) =>
    c.body(null, (await hasArtifact(c.req.param())) ? 200 : 404),
  )
  .get("/artifacts/:jobId/:name", async (c) => {
    const object = await getArtifact(c.req.param());
    return object
      ? c.body(object.body, 200, {
          "content-type": object.httpMetadata?.contentType ?? "application/octet-stream",
          "x-content-type-options": "nosniff",
          "content-disposition": "attachment",
        })
      : c.json({ error: "not found" }, 404);
  })
  .put("/recipes", async (c) => {
    const declared = Number(c.req.header("content-length") ?? 0);
    if (declared > MAX_RECIPE_BYTES) return c.json({ error: "too-large" }, 413);
    const bytes = new Uint8Array(await c.req.arrayBuffer());
    if (bytes.length > MAX_RECIPE_BYTES) return c.json({ error: "too-large" }, 413);
    const text = new TextDecoder().decode(bytes);
    const parsed = parseRecipe(
      (() => {
        try {
          return JSON.parse(text);
        } catch {
          return undefined;
        }
      })(),
    );
    if (!parsed.success)
      return c.json({ error: "invalid", issues: parsed.issues.map((i) => i.message) }, 400);
    return c.json({ name: await saveRecipe(parsed.output) });
  })
  .get("/recipes", async (c) => {
    const rows = await listRecipeRows();
    await Promise.all(newlyInvalid(rows).map(markRecipeInvalid));
    return c.json({ recipes: toListItems(rows) });
  })
  .get("/chat", (c) =>
    streamSSE(c, async (stream) => {
      for await (const chunk of generateChat(c.req.query("q") ?? "hi")) {
        await stream.writeSSE({ data: JSON.stringify(chunk) });
      }
    }),
  );
export type AppType = typeof app;
