import { expect, test } from "bun:test";
import type { Job } from "@/modules/job/domain";
import { createJob, type CreateJobPorts } from "@/modules/job/features/create-job/server/handler";

const recipe = {
  name: "fixture",
  workflow: {
    nodes: [{ id: "image", type: "comfy_workflow", inputs: { workflow: "{}" } }],
    output: { node: "image", output: "image" },
  },
  models: [
    {
      repository: "Comfy-Org/Qwen-Image",
      revision: "1f12b17be14c89b026c51a91d67c32f84bb047bc",
      path: "split_files/vae/qwen_image_vae.safetensors",
      folder: "vae",
    },
  ],
  promptTemplate: "template",
  slots: [{ name: "image_1", label: "元の画像", min: 1, max: 1 }],
  ui: { fields: [] },
};
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).buffer;

const harness = () => {
  const inserted: Pick<Job, "kind" | "recipeSnapshot" | "input">[] = [];
  const stored: string[] = [];
  const ports: CreateJobPorts = {
    loadRecipe: async () => ({ body: JSON.stringify(recipe), validation: 1 }),
    putImage: async (uploadId, slot) => {
      stored.push(slot);
      return `artifacts/${uploadId}/${slot}.png`;
    },
    insertJob: async (job) => {
      inserted.push(job);
      return "job-1";
    },
    enqueue: async () => {},
    newUploadId: () => "upload-1",
    newSeed: () => 7,
  };
  return { ports, inserted, stored };
};
const request = { recipeName: "fixture", text: "猫", images: { image_1: png } };

test("雛形と本文を合わせ、画像はキーで Job に残す", async () => {
  const { ports, inserted } = harness();
  expect(await createJob(ports, request)).toEqual({ ok: true, jobId: "job-1" });
  expect(JSON.parse(inserted[0]?.input ?? "{}")).toEqual({
    prompt: "template\n猫",
    seed: 7,
    images: { image_1: "artifacts/upload-1/image_1.png" },
  });
});

test("画像が足りない、余る、PNG でないときは何も保存しない", async () => {
  const notPng = new Uint8Array([1, 2, 3]).buffer;
  const invalid: Record<string, ArrayBuffer>[] = [
    {},
    { image_1: png, other: png },
    { image_1: notPng },
  ];
  for (const images of invalid) {
    const { ports, inserted, stored } = harness();
    expect(await createJob(ports, { ...request, images })).toEqual({
      ok: false,
      reason: "invalid-images",
    });
    expect([inserted.length, stored.length]).toEqual([0, 0]);
  }
});
