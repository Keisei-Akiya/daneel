import { mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { TestWorkflowEnvironment } from "@temporalio/testing";

const port = Number(process.env["TEMPORAL_PORT"] ?? 7233);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error("TEMPORAL_PORT must be a valid TCP port");
const stateHome = process.env["XDG_STATE_HOME"] ?? join(homedir(), ".local", "state");
const dbFilename =
  process.env["TEMPORAL_DB_FILENAME"] ?? join(stateHome, "daneel-temporal", "temporal.db");
await mkdir(dirname(dbFilename), { recursive: true });
const environment = await TestWorkflowEnvironment.createLocal({
  server: { ip: "127.0.0.1", port, dbFilename, ui: false, startupTimeout: "30s" },
});
process.stdout.write(`Temporal server listening at ${environment.address}\n`);

let stopped = false;
const keepAlive = setInterval(() => undefined, 60_000);
await new Promise<void>((resolve) => {
  const stop = async (): Promise<void> => {
    if (stopped) return;
    stopped = true;
    await environment.teardown();
    clearInterval(keepAlive);
    resolve();
  };
  process.once("SIGINT", () => void stop());
  process.once("SIGTERM", () => void stop());
});
