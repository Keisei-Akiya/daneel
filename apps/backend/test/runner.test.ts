import { describe, expect, test } from "vitest";
import { createJobRunner, InputError, MAX_ACTIVE_AND_PENDING } from "../src/index.ts";
import { memoryStores, PNG, waitForStatus } from "./memory.ts";

const work = (run: () => Promise<Uint8Array>) => async () => ({
  kind: "imagine" as const,
  input: { seed: 1 },
  run: async () => ({ bytes: await run(), contentType: "image/png" }),
});

describe("JobRunner", () => {
  test("pending -> running -> done, and the Artifact becomes readable", async () => {
    const { store, artifacts } = memoryStores();
    const runner = createJobRunner(store, artifacts);
    const job = await runner.admit(work(async () => PNG));
    expect(job?.status).toBe("pending");
    await waitForStatus(runner, job!.id, "done");
    expect((await runner.find(job!.id))?.job.status).toBe("done");
    expect((await runner.readArtifact(job!.id))?.bytes).toBe(PNG);
  });

  test("a failing run ends failed with a fixed message and no Artifact", async () => {
    const { store, artifacts } = memoryStores();
    const runner = createJobRunner(store, artifacts);
    const job = await runner.admit(
      work(async () => {
        throw new Error("secret");
      }),
    );
    await waitForStatus(runner, job!.id, "failed");
    const found = await runner.find(job!.id);
    expect(found?.job.status).toBe("failed");
    expect(found?.job.error).not.toContain("secret");
    expect(await runner.readArtifact(job!.id)).toBeUndefined();
  });

  test("an invalid result size fails the Job", async () => {
    const { store, artifacts } = memoryStores();
    const runner = createJobRunner(store, artifacts);
    const job = await runner.admit(work(async () => new Uint8Array(0)));
    await waitForStatus(runner, job!.id, "failed");
    expect((await runner.find(job!.id))?.job.status).toBe("failed");
  });

  test("refuses beyond the cap without running prepare, and frees the slot afterwards", async () => {
    const { store, artifacts } = memoryStores();
    const runner = createJobRunner(store, artifacts);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const admitted = [];
    for (let i = 0; i < MAX_ACTIVE_AND_PENDING; i += 1) {
      admitted.push(await runner.admit(work(async () => (await gate, PNG))));
    }
    let prepared = false;
    const refused = await runner.admit(async () => {
      prepared = true;
      return work(async () => PNG)();
    });
    expect(refused).toBeUndefined();
    expect(prepared).toBe(false);
    release();
    for (let i = 0; i < 200; i += 1) {
      const next = await runner.admit(work(async () => PNG));
      if (next) return;
      await new Promise((r) => setTimeout(r, 5));
    }
    throw new Error("slot was never freed");
  });

  test("a throwing prepare releases its slot and rethrows", async () => {
    const { store, artifacts } = memoryStores();
    const runner = createJobRunner(store, artifacts);
    for (let i = 0; i < MAX_ACTIVE_AND_PENDING + 2; i += 1) {
      await expect(
        runner.admit(async () => {
          throw new InputError("bad");
        }),
      ).rejects.toThrow(InputError);
    }
    expect(await runner.admit(work(async () => PNG))).toBeDefined();
  });

  test("Artifacts of unfinished Jobs are not readable", async () => {
    const { store, artifacts } = memoryStores();
    const runner = createJobRunner(store, artifacts);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const job = await runner.admit(work(async () => (await gate, PNG)));
    expect(await runner.readArtifact(job!.id)).toBeUndefined();
    release();
  });
});
