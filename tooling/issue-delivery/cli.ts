import { Client, Connection, WorkflowExecutionAlreadyStartedError } from "@temporalio/client";
import temporalProtoPackage from "@temporalio/proto";
import { readFile } from "node:fs/promises";
import { issueDelivery, getDeliveryState, submitDeliveryEvent } from "./workflow.ts";
import { assertEventEvidence, assertOpenIssue } from "./github.ts";
import { repository, isEvent, type IssueRef, type Phase } from "./model.ts";
import { hasFreshPoller } from "./readiness.ts";
import { taskQueue, workflowId } from "./names.ts";

const temporalProto = temporalProtoPackage.temporal;

const serverCommand = "aube run issue:delivery:server";
const workerCommand = "aube run issue:delivery:worker";
const namespace = process.env["TEMPORAL_NAMESPACE"] ?? "default";
const ref = (value: string): IssueRef => {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1)
    throw new Error("issue number must be a positive integer");
  return { repo: repository, number };
};
const nextAction = (phase: Phase): string => {
  switch (phase) {
    case "test-preparation":
      return "Operator/agent: formalize acceptance criteria and submit prepared";
    case "implementation":
      return "Operator/agent: implement the change and submit implemented with current HEAD SHA";
    case "verification":
      return "Operator/agent: run the recorded checks and submit verified for the implementation SHA";
    case "pr-registration":
      return "Operator: register or update the PR, then submit PR number and HEAD SHA";
    case "review":
      return "Reviewer: submit approved, changes-requested, or waiting for the current PR SHA; if its head changes, submit head-changed";
    case "approval":
      return "Operator: approve the current PR and SHA, then submit approved; if its head changes, submit head-changed";
    case "merge-confirmation":
      return "Operator: merge using existing procedures, then submit the PR and merge commit evidence; if its head changes before merge, submit head-changed";
    case "final-check":
      return "Operator: verify the actual merged PR and submit final-checked";
    case "cleanup":
      return "Worker removes the local branch; if cleanupError is set, resolve it and submit cleanup-retry";
    case "complete":
      return "No further action";
    default:
      throw new Error("unknown delivery phase");
  }
};
const client = async (): Promise<{ connection: Connection; temporal: Client }> => {
  try {
    const connection = await Connection.connect({
      address: process.env["TEMPORAL_ADDRESS"] ?? "localhost:7233",
    });
    return { connection, temporal: new Client({ connection }) };
  } catch (error) {
    throw new Error(`Cannot connect to the Temporal server. Start it with ${serverCommand}`, {
      cause: error,
    });
  }
};
const assertWorker = async (temporal: Client): Promise<void> => {
  const hasWorker = await temporal.workflowService
    .describeTaskQueue({
      namespace,
      taskQueue: { name: taskQueue },
      taskQueueType: temporalProto.api.enums.v1.TaskQueueType.TASK_QUEUE_TYPE_WORKFLOW,
    })
    .then(({ pollers }) => hasFreshPoller(pollers ?? [], Date.now()))
    .catch((error: unknown) => {
      throw new Error(`Cannot reach the Temporal server. Start it with ${serverCommand}`, {
        cause: error,
      });
    });
  if (!hasWorker) {
    throw new Error(
      `No active Worker polls task queue "${taskQueue}". Start it with ${workerCommand}`,
    );
  }
};

const main = async (args: ReadonlyArray<string>): Promise<void> => {
  const [command, number, eventPath] = args;
  if (!command || !number)
    throw new Error("usage: aube run issue:delivery <start|status|submit> <issue> [event.json]");
  const issue = ref(number);
  const { connection, temporal } = await client();
  try {
    await assertWorker(temporal);
    if (command === "start") {
      await assertOpenIssue(issue);
      try {
        await temporal.workflow.start(issueDelivery, {
          workflowId: workflowId(issue.number),
          workflowIdReusePolicy: "REJECT_DUPLICATE",
          taskQueue,
          args: [issue],
        });
        process.stdout.write(`Started ${workflowId(issue.number)}\n`);
      } catch (error) {
        if (
          error instanceof WorkflowExecutionAlreadyStartedError ||
          (error instanceof Error && /already started|already exists/u.test(error.message))
        ) {
          process.stdout.write(`Already running or completed: ${workflowId(issue.number)}\n`);
          return;
        }
        throw error;
      }
      return;
    }
    const handle = temporal.workflow.getHandle(workflowId(issue.number));
    if (command === "status") {
      const description = await handle.describe();
      const state =
        description.status.name === "COMPLETED"
          ? await handle.result()
          : await handle.query(getDeliveryState);
      process.stdout.write(
        `${JSON.stringify({ ...state, next: nextAction(state.phase) }, null, 2)}\n`,
      );
      return;
    }
    if (command === "submit" && eventPath) {
      const parsed: unknown = JSON.parse(await readFile(eventPath, "utf8"));
      if (!isEvent(parsed)) throw new Error("event JSON has an invalid shape");
      const event = parsed;
      await assertEventEvidence(issue, event);
      const state = await handle.executeUpdate(submitDeliveryEvent, { args: [event] });
      process.stdout.write(`${JSON.stringify(state, null, 2)}\n`);
      return;
    }
    throw new Error("usage: aube run issue:delivery <start|status|submit> <issue> [event.json]");
  } finally {
    await connection.close();
  }
};

await main(process.argv.slice(2)).catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
