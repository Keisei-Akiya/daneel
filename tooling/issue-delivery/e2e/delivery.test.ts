import { afterAll, beforeAll, expect, test } from "bun:test";
import { TestWorkflowEnvironment } from "@temporalio/testing";
import { Worker } from "@temporalio/worker";
import type { Event } from "@/tooling/issue-delivery/model.ts";
import {
  getDeliveryState,
  issueDelivery,
  submitDeliveryEvent,
} from "@/tooling/issue-delivery/workflow.ts";

const sha = "0123456789abcdef0123456789abcdef01234567";
const mergeSha = "1111111111111111111111111111111111111111";
const evidence = { command: "aube run lint", result: "pass", exitCode: 0 };
const pr = { round: 1, number: 1, sha };
const events: ReadonlyArray<Event> = [
  { kind: "prepared", phase: "test-preparation", round: 1, acceptanceCriteria: "done" },
  { kind: "implemented", phase: "implementation", round: 1, sha },
  { kind: "verified", phase: "verification", round: 1, sha, evidence },
  { kind: "pr-registered", phase: "pr-registration", ...pr },
  { kind: "reviewed", phase: "review", ...pr, decision: { kind: "approved" } },
  { kind: "approved", phase: "approval", ...pr },
  { kind: "merged", phase: "merge-confirmation", ...pr, mergeSha },
  { kind: "final-checked", phase: "final-check", ...pr, mergeSha, evidence },
];

let environment: TestWorkflowEnvironment;
beforeAll(async () => {
  environment = await TestWorkflowEnvironment.createLocal({ server: { startupTimeout: "30s" } });
}, 120_000);
afterAll(async () => {
  await environment?.teardown();
});

test("cleanup の失敗は残り、cleanup-retry で成功すると完了する", async () => {
  const calls: unknown[] = [];
  const worker = await Worker.create({
    connection: environment.nativeConnection,
    taskQueue: "delivery-test",
    workflowsPath: new URL("../workflow.ts", import.meta.url).pathname,
    activities: {
      cleanupLocalBranch: async (...args: unknown[]) => {
        calls.push(args);
        if (calls.length === 1) throw new Error("wt kept the branch");
      },
    },
  });
  await worker.runUntil(async () => {
    const handle = await environment.client.workflow.start(issueDelivery, {
      workflowId: "delivery-test-1",
      taskQueue: "delivery-test",
      args: [{ repo: "Keisei-Akiya/daneel", number: 1 }],
    });
    for (const event of events) await handle.executeUpdate(submitDeliveryEvent, { args: [event] });
    let state = await handle.query(getDeliveryState);
    while (state.cleanupError === undefined) {
      await Bun.sleep(100);
      state = await handle.query(getDeliveryState);
    }
    expect(state).toMatchObject({ phase: "cleanup", cleanupError: "wt kept the branch" });
    await handle.executeUpdate(submitDeliveryEvent, {
      args: [{ kind: "cleanup-retry", phase: "cleanup", round: 1 }],
    });
    expect(await handle.result()).toMatchObject({ phase: "complete" });
    expect(calls).toHaveLength(2);
  });
}, 120_000);
