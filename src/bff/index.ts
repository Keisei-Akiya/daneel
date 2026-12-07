import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { env } from "void/env";
import { kv } from "void/kv";
import { generateChat } from "@/api";
import { isAuthorized } from "@/api/domains/artifact/cores/authorize";
import { getArtifact, hasArtifact, putArtifact } from "@/api/domains/artifact/repositories";

export const app = new Hono()
  .basePath("/api")
  .get("/ping", (c) => c.json({ ok: true }))
  .get("/session/:id", async (c) => c.json(await kv.get(`session:${c.req.param("id")}`)))
  .use("/artifacts/*", async (c, next) =>
    isAuthorized(c.req.header("authorization"), String(env.ARTIFACT_TOKEN ?? ""))
      ? next()
      : c.json({ error: "unauthorized" }, 401),
  )
  .put("/artifacts/:jobId/:name", async (c) =>
    c.json({
      key: await putArtifact(
        c.req.param(),
        await c.req.arrayBuffer(),
        c.req.header("content-type") ?? "application/octet-stream",
      ),
    }),
  )
  .on("HEAD", "/artifacts/:jobId/:name", async (c) =>
    c.body(null, (await hasArtifact(c.req.param())) ? 200 : 404),
  )
  .get("/artifacts/:jobId/:name", async (c) => {
    const object = await getArtifact(c.req.param());
    return object
      ? c.body(object.body, 200, {
          "content-type": object.httpMetadata?.contentType ?? "application/octet-stream",
        })
      : c.json({ error: "not found" }, 404);
  })
  .get("/chat", (c) =>
    streamSSE(c, async (stream) => {
      for await (const chunk of generateChat(c.req.query("q") ?? "hi")) {
        await stream.writeSSE({ data: JSON.stringify(chunk) });
      }
    }),
  );
export type AppType = typeof app;
