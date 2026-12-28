import { expect, test } from "bun:test";
import type { ProcessJobPorts } from "@/modules/job/features/process-job/server/handler";
import { runGeneration, type StepRunner } from "@/modules/job/features/process-job/server/workflow";
import type { Job } from "@/modules/job/domain";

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
const key = "artifacts/job-1/result.png";

const retrying: StepRunner = async (_name, config, work) => {
  const attempt = async (left: number): Promise<Awaited<ReturnType<typeof work>>> => {
    try {
      return await work();
    } catch (error) {
      if (left === 0) throw error;
      return attempt(left - 1);
    }
  };
  return attempt(config.retries.limit);
};

const harness = (
  runModal: ProcessJobPorts["runModal"],
  options: {
    putArtifact?: ProcessJobPorts["putArtifact"];
    initial?: Partial<Job>;
  } = {},
) => {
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
    loadImage: async () => bytes,
    loadJob: async () => job,
    saveJob: async (next) => {
      job = next;
    },
    runModal: async (workflow) => {
      modalCalls += 1;
      return runModal(workflow);
    },
    putArtifact:
      options.putArtifact ??
      (async (_ref, body) => {
        stored.set("artifacts/job-1/result.png", body);
        return "artifacts/job-1/result.png";
      }),
    hasArtifact: async () => (stored.has(key) ? key : undefined),
    saveArtifact: async () => {},
  };
  return { ports, getJob: () => job, stored, modalCalls: () => modalCalls };
};

const run = (ports: ProcessJobPorts) => runGeneration(ports, retrying, "job-1");

test("生成して R2 に保存し、Job を完了にする", async () => {
  const h = harness(async () => ({ ok: true, bytes }));
  await run(h.ports);
  expect(h.getJob()).toMatchObject({ status: "done", attempts: 1 });
  expect([...new Uint8Array(h.stored.get(key) ?? new ArrayBuffer(0))]).toEqual([1, 2, 3]);
});

test("直せないエラーは再実行せずに失敗にする", async () => {
  const h = harness(async () => ({
    ok: false,
    classification: "permanent",
    error: "bad workflow",
  }));
  await run(h.ports);
  expect(h.getJob()).toMatchObject({ status: "failed", error: "bad workflow" });
  expect(h.modalCalls()).toBe(1);
});

test("一時的なエラーは再実行で回復する", async () => {
  let attempt = 0;
  const h = harness(async () => {
    attempt += 1;
    return attempt === 1
      ? { ok: false, classification: "transient", error: "temporary" }
      : { ok: true, bytes };
  });
  await run(h.ports);
  expect(h.getJob()).toMatchObject({ status: "done", attempts: 2 });
});

test("再実行を使い切ると失敗になる", async () => {
  const h = harness(async () => ({ ok: false, classification: "transient", error: "offline" }));
  await run(h.ports);
  expect(h.getJob()).toMatchObject({ status: "failed", error: "offline" });
  expect(h.modalCalls()).toBe(6);
});

test("記録の段で失敗しても Modal を呼び直さない", async () => {
  const h = harness(async () => ({ ok: true, bytes }));
  let saves = 0;
  await run({
    ...h.ports,
    saveArtifact: async () => {
      saves += 1;
      if (saves === 1) throw new Error("D1 unavailable");
    },
  });
  expect(h.getJob().status).toBe("done");
  expect(h.modalCalls()).toBe(1);
});

test("R2 に結果があれば生成の段をやり直しても Modal を呼ばない", async () => {
  const h = harness(async () => ({ ok: true, bytes }));
  h.stored.set(key, bytes);
  await run(h.ports);
  expect(h.getJob().status).toBe("done");
  expect(h.modalCalls()).toBe(0);
});

test("完了した Job は何もしない", async () => {
  const h = harness(async () => ({ ok: true, bytes }), { initial: { status: "done" } });
  await run(h.ports);
  expect(h.modalCalls()).toBe(0);
});

test("R2 への保存に失敗した Job は完了にしない", async () => {
  const h = harness(async () => ({ ok: true, bytes }), {
    putArtifact: async () => {
      throw new Error("R2 unavailable");
    },
  });
  await run(h.ports);
  expect(h.getJob()).toMatchObject({ status: "failed", error: "R2 unavailable" });
});

test("画像のキーは中身に置き換えて Modal に渡す", async () => {
  let sent: unknown;
  const { ports } = harness(
    async (workflow) => {
      sent = workflow;
      return { ok: true, bytes };
    },
    { initial: { input: JSON.stringify({ prompt: "p", images: { image_1: "k" } }) } },
  );
  await run(ports);
  expect(sent).toMatchObject({ nodes: [{ inputs: { images: { image_1: "AQID" } } }] });
});
