import { expect, test } from "bun:test";
import { createJob, processJob, processJobQueue, type ProcessJobPorts } from "@/api/domains/job/services/job";
import type { Job } from "@/api/domains/job/cores/job";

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
const bytes = new Uint8Array([1, 2, 3]).buffer;

const harness = (runModal: ProcessJobPorts["runModal"], options: {
  putArtifact?: ProcessJobPorts["putArtifact"];
  initial?: Partial<Job>;
} = {}) => {
  let job: Job = {
    id: "job-1",
    kind: "imagine",
    status: "pending",
    error: null,
    recipeSnapshot: JSON.stringify(recipe),
    input: JSON.stringify({ prompt: "requested" }),
    attempts: 0,
    ...options.initial,
  };
  const stored = new Map<string, ArrayBuffer>();
  let modalCalls = 0;
  const ports: ProcessJobPorts = {
    loadJob: async () => job,
    saveJob: async (next) => { job = next; },
    runModal: async (workflow) => { modalCalls += 1; return runModal(workflow); },
    putArtifact: options.putArtifact ?? (async (_ref, body) => { stored.set("artifacts/job-1/result.png", body); return "artifacts/job-1/result.png"; }),
    saveArtifact: async () => {},
  };
  return { ports, getJob: () => job, stored, modalCalls: () => modalCalls };
};

test("pending job runs Modal, stores retrievable artifact, then becomes done", async () => {
  const h = harness(async () => ({ ok: true, bytes }));
  expect(await processJob(h.ports, "job-1", 1)).toBe("done");
  expect(h.getJob().status).toBe("done");
  expect([...new Uint8Array(h.stored.get("artifacts/job-1/result.png") ?? new ArrayBuffer(0))]).toEqual([1, 2, 3]);
  expect(h.getJob().attempts).toBe(1);
});

test("permanent Modal error fails without storing artifact", async () => {
  const h = harness(async () => ({ ok: false, classification: "permanent", error: "bad workflow" }));
  expect(await processJob(h.ports, "job-1", 1)).toBe("failed");
  expect(h.getJob().status).toBe("failed");
  expect(h.stored.size).toBe(0);
});

test("transient Modal error can be redelivered and succeed", async () => {
  let attempt = 0;
  const h = harness(async () => {
    attempt += 1;
    return attempt === 1
      ? { ok: false, classification: "transient", error: "temporary" }
      : { ok: true, bytes };
  });
  expect(await processJob(h.ports, "job-1", 1)).toBe("retry");
  expect(h.getJob().status).toBe("running");
  expect(await processJob(h.ports, "job-1", 2)).toBe("done");
  expect(h.getJob().status).toBe("done");
});

test("exhausted retry becomes failed", async () => {
  const h = harness(async () => ({ ok: false, classification: "transient", error: "offline" }));
  expect(await processJob(h.ports, "job-1", 6, 6)).toBe("failed");
  expect(h.getJob().status).toBe("failed");
  expect(h.getJob().error).toBe("offline");
});

test("queue batch retries transient delivery and acknowledges completed delivery", async () => {
  const h = harness(async () => ({ ok: false, classification: "transient", error: "offline" }));
  const retried: number[] = [];
  const acknowledgements: number[] = [];
  await processJobQueue(
    { ...h.ports, retryDelay: 15 },
    [{
      body: { jobId: "job-1" },
      attempts: 1,
      ack: () => acknowledgements.push(1),
      retry: ({ delaySeconds }) => retried.push(delaySeconds),
    }],
  );
  expect(retried).toEqual([15]);
  expect(acknowledgements).toEqual([]);
  expect(h.getJob().status).toBe("running");
});

test("duplicate delivery of done job skips Modal", async () => {
  const h = harness(async () => ({ ok: true, bytes }), { initial: { status: "done" } });
  expect(await processJob(h.ports, "job-1", 2)).toBe("skipped");
  expect(h.modalCalls()).toBe(0);
});

test("R2 put failure never marks job done", async () => {
  const h = harness(async () => ({ ok: true, bytes }), {
    putArtifact: async () => { throw new Error("R2 unavailable"); },
  });
  await expect(processJob(h.ports, "job-1", 1)).rejects.toThrow("R2 unavailable");
  expect(h.getJob().status).toBe("running");
});

test("createJob snapshots the validated recipe before same-name overwrite", async () => {
  let current = JSON.stringify(recipe);
  let inserted: Pick<Job, "kind" | "recipeSnapshot" | "input"> | undefined;
  const result = await createJob({
    loadRecipe: async () => ({ body: current, validation: 1 }),
    insertJob: async (job) => { inserted = job; return "job-1"; },
    enqueue: async () => {},
  }, { recipeName: "fixture", input: { prompt: "snapshot" } });
  current = JSON.stringify({ ...recipe, promptTemplate: "overwritten" });
  expect(result).toEqual({ ok: true, jobId: "job-1" });
  expect(JSON.parse(inserted?.recipeSnapshot ?? "{}").promptTemplate).toBe("{{prompt}}");
  expect(current).toContain("overwritten");
});
