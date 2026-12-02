import {
  createImagine,
  createJobRunner,
  createMockGenerator,
  type ArtifactStore,
  type Job,
  type JobStore,
} from "@daneel/backend";
import type { JobId } from "@daneel/contracts";
import { describe, expect, test } from "vitest";
import { createImagineRoutes, originMatchesHost } from "../src/imagine/routes.ts";

const setup = () => {
  const jobs = new Map<JobId, Job>();
  const blobs = new Map<JobId, { bytes: Uint8Array; contentType: string }>();
  const store: JobStore = {
    save: async (job) => void jobs.set(job.id, job),
    find: async (id) => jobs.get(id),
  };
  const artifacts: ArtifactStore = {
    put: async (id, bytes, contentType) => void blobs.set(id, { bytes, contentType }),
    get: async (id) => blobs.get(id),
  };
  const runner = createJobRunner(store, artifacts);
  const imagine = createImagine(runner, createMockGenerator(4), async (source) => source);
  return createImagineRoutes({
    imagine,
    runner,
    trustedHosts: new Set(["localhost"]),
    uploadTimeoutMs: 2000,
  });
};

const headers = { origin: "http://localhost:3000", host: "localhost:3000" };

const form = (entries: Record<string, string | Blob>): FormData => {
  const data = new FormData();
  for (const [name, value] of Object.entries(entries)) data.append(name, value);
  return data;
};
const png = () => new Blob([Uint8Array.from([137, 80, 78, 71, 1])], { type: "image/png" });

const post = (app: ReturnType<typeof setup>, body: FormData, extra: Record<string, string> = {}) =>
  app.request("/api/imagine", { method: "POST", body, headers: { ...headers, ...extra } });

describe("originMatchesHost", () => {
  const trusted = new Set(["localhost"]);
  const req = (h: Record<string, string>) => new Request("http://x/", { headers: h });
  test("same origin on a trusted host", () =>
    expect(originMatchesHost(req(headers), trusted)).toBe(true));
  test("missing origin", () =>
    expect(originMatchesHost(req({ host: "localhost:3000" }), trusted)).toBe(false));
  test("origin and host differ", () =>
    expect(
      originMatchesHost(req({ origin: "http://localhost:1", host: "localhost:2" }), trusted),
    ).toBe(false));
  test("untrusted host", () =>
    expect(originMatchesHost(req({ origin: "http://evil.test", host: "evil.test" }), trusted)).toBe(
      false,
    ));
  test("cross-site fetch metadata", () =>
    expect(originMatchesHost(req({ ...headers, "sec-fetch-site": "cross-site" }), trusted)).toBe(
      false,
    ));
});

describe("POST /imagine", () => {
  test("rejects a cross-origin request with 403", async () => {
    const res = await setup().request("/api/imagine", {
      method: "POST",
      body: form({ face: png(), clothesPose: png() }),
      headers: { origin: "http://evil.test", host: "localhost:3000" },
    });
    expect(res.status).toBe(403);
  });

  test("rejects a non-multipart body with 400", async () => {
    const res = await setup().request("/api/imagine", {
      method: "POST",
      body: "{}",
      headers: { ...headers, "content-type": "application/json" },
    });
    expect(res.status).toBe(400);
  });

  test("rejects a missing image with 400", async () => {
    expect((await post(setup(), form({ face: png() }))).status).toBe(400);
  });

  test("rejects an unknown field with 400", async () => {
    expect(
      (await post(setup(), form({ face: png(), clothesPose: png(), extra: "x" }))).status,
    ).toBe(400);
  });

  test("rejects a bad seed with 400", async () => {
    expect(
      (await post(setup(), form({ face: png(), clothesPose: png(), seed: "-1" }))).status,
    ).toBe(400);
  });

  test("rejects an over-large declared body with 413", async () => {
    const res = await post(setup(), form({ face: png(), clothesPose: png() }), {
      "content-length": String(40 * 1024 * 1024),
    });
    expect(res.status).toBe(413);
  });

  test("accepts a job, runs it, and serves the Artifact", async () => {
    const app = setup();
    const res = await post(app, form({ face: png(), clothesPose: png(), seed: "5", prompt: "hi" }));
    expect(res.status).toBe(202);
    const view = (await res.json()) as { id: string; kind: string; seed: number; status: string };
    expect(view).toMatchObject({ kind: "imagine", seed: 5 });
    expect(JSON.stringify(view)).not.toContain("hi");

    for (let i = 0; i < 200; i += 1) {
      const poll = (await (await app.request(`/api/jobs/${view.id}`)).json()) as { status: string };
      if (poll.status === "done") break;
      await new Promise((r) => setTimeout(r, 5));
    }
    const art = await app.request(`/api/jobs/${view.id}/artifact`);
    expect(art.status).toBe(200);
    expect(art.headers.get("content-type")).toBe("image/png");
    expect(art.headers.get("x-content-type-options")).toBe("nosniff");
  });
});

describe("GET /jobs", () => {
  test("404 for a malformed or unknown id", async () => {
    const app = setup();
    expect((await app.request("/api/jobs/nope")).status).toBe(404);
    expect((await app.request("/api/jobs/018f0000-0000-7000-8000-000000000000")).status).toBe(404);
    expect((await app.request("/api/jobs/nope/artifact")).status).toBe(404);
  });
});
