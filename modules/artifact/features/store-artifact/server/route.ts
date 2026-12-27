import { Hono } from "hono";
import { checkUpload } from "./rules";
import { getArtifact, hasArtifact, putArtifact } from "./persistence";

const uploadStatus = (verdict: "length-required" | "too-large" | "type-not-allowed") =>
  verdict === "too-large" ? 413 : verdict === "length-required" ? 411 : 415;

export const storeArtifactRoutes = new Hono()
  .put("/artifacts/:jobId/:name", async (c) => {
    const verdict = checkUpload(c.req.header("content-length"), c.req.header("content-type"));
    if (verdict !== "ok") return c.json({ error: verdict }, uploadStatus(verdict));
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
  });
