import { InputError, isJobId, toView, type Imagine, type JobRunner } from "@daneel/backend";
import type { ImagineJobView, JobView } from "@daneel/contracts";
import { Hono } from "hono";
import { PayloadTooLarge, UploadTimeout, parseSubmission, readBoundedBody } from "./upload.ts";

export type ImagineDeps = Readonly<{
  imagine: Imagine;
  runner: JobRunner;
  trustedHosts: ReadonlySet<string>;
  uploadTimeoutMs: number;
}>;

/** Mutations must come from a same-origin page served under an explicitly trusted Host. */
export const originMatchesHost = (request: Request, trustedHosts: ReadonlySet<string>): boolean => {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host || origin === "null") return false;
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin") return false;
  try {
    const parsed = new URL(origin);
    return (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      trustedHosts.has(parsed.hostname.toLowerCase()) &&
      parsed.host.toLowerCase() === host.toLowerCase()
    );
  } catch {
    return false;
  }
};

const seedOf = (input: unknown): number | undefined =>
  typeof input === "object" && input !== null && "seed" in input && typeof input.seed === "number"
    ? input.seed
    : undefined;

const viewOf = (found: Awaited<ReturnType<JobRunner["find"]>> & {}): JobView | ImagineJobView => {
  const view = toView(found.job, found.progress);
  const seed = seedOf(found.job.input);
  return found.job.kind === "imagine" && seed !== undefined
    ? ({ ...view, kind: "imagine", seed } as ImagineJobView)
    : view;
};

export const createImagineRoutes = ({
  imagine,
  runner,
  trustedHosts,
  uploadTimeoutMs,
}: ImagineDeps) =>
  new Hono()
    .basePath("/api")
    .post("/imagine", async (c) => {
      if (!originMatchesHost(c.req.raw, trustedHosts))
        return c.json({ error: "Cross-origin requests are not allowed." }, 403);
      const contentType = c.req.header("content-type") ?? "";
      try {
        const job = await imagine.submit(async () => {
          if (!/^multipart\/form-data\s*;/i.test(contentType))
            throw new InputError("Expected multipart form data.");
          const body = await readBoundedBody(c.req.raw, uploadTimeoutMs);
          return parseSubmission(body, contentType);
        });
        if (!job) return c.json({ error: "The job queue is full." }, 429);
        const found = await runner.find(job.id);
        return found ? c.json(viewOf(found), 202) : c.json({ error: "Job not found." }, 404);
      } catch (error) {
        if (error instanceof PayloadTooLarge) {
          c.header("connection", "close");
          return c.json({ error: "Request exceeds the 34 MiB limit." }, 413);
        }
        if (error instanceof UploadTimeout) {
          c.header("connection", "close");
          return c.json({ error: "Request body upload timed out." }, 408);
        }
        if (error instanceof InputError) return c.json({ error: error.message }, 400);
        return c.json({ error: "The job could not be saved." }, 500);
      }
    })
    .get("/jobs/:id", async (c) => {
      const id = c.req.param("id");
      const found = isJobId(id) ? await runner.find(id) : undefined;
      return found ? c.json(viewOf(found), 200) : c.json({ error: "Job not found." }, 404);
    })
    .get("/jobs/:id/artifact", async (c) => {
      const id = c.req.param("id");
      const artifact = isJobId(id) ? await runner.readArtifact(id) : undefined;
      if (!artifact) return c.json({ error: "Artifact not found." }, 404);
      return c.body(artifact.bytes as Uint8Array<ArrayBuffer>, 200, {
        "content-type": artifact.contentType,
        "x-content-type-options": "nosniff",
        "content-disposition": "inline",
      });
    });
