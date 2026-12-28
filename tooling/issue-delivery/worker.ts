import { NativeConnection, Worker } from "@temporalio/worker";
import * as activities from "./activities.ts";
import { taskQueue } from "./names.ts";

const connection = await NativeConnection.connect({
  address: process.env["TEMPORAL_ADDRESS"] ?? "localhost:7233",
});
const worker = await Worker.create({
  connection,
  namespace: process.env["TEMPORAL_NAMESPACE"] ?? "default",
  taskQueue,
  activities,
  workflowsPath: new URL("./workflow.ts", import.meta.url).pathname,
  maxConcurrentWorkflowTaskExecutions: 2,
});
await worker.run();
