import { afterAll, expect, test } from "bun:test";
import { Client, Connection } from "@temporalio/client";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { taskQueue, workflowId } from "@/tooling/issue-delivery/names.ts";
import { issueDelivery } from "@/tooling/issue-delivery/workflow.ts";

const script = (name: string) => new URL(`../${name}.ts`, import.meta.url).pathname;
const children: Bun.Subprocess[] = [];
const start = (name: string, env: Record<string, string | undefined>) => {
  const child = Bun.spawn([process.execPath, script(name)], {
    env,
    stdout: "ignore",
    stderr: "inherit",
  });
  children.push(child);
  return child;
};
const status = async (env: Record<string, string | undefined>) => {
  const child = Bun.spawn([process.execPath, script("cli"), "status", "930012"], {
    env,
    stdout: "pipe",
    stderr: "pipe",
  });
  return `${await new Response(child.stdout).text()}${await new Response(child.stderr).text()}`;
};
const until = async (env: Record<string, string | undefined>, expected: string) => {
  let output = "";
  for (let attempt = 0; attempt < 60; attempt += 1) {
    output = await status(env);
    if (output.includes(expected)) return;
    await Bun.sleep(500);
  }
  throw new Error(`expected ${expected}, got ${output}`);
};
const stop = async (child: ReturnType<typeof start>) => {
  child.kill("SIGTERM");
  await child.exited;
};

afterAll(async () => {
  for (const child of children) child.kill("SIGTERM");
  await Promise.all(children.map((child) => child.exited));
});

test("サーバーと Worker の不在を知らせ、再起動後も状態が残る", async () => {
  const directory = await mkdtemp(join(tmpdir(), "delivery-server-"));
  const address = "127.0.0.1:7391";
  const env = {
    ...process.env,
    TEMPORAL_PORT: "7391",
    TEMPORAL_ADDRESS: address,
    TEMPORAL_DB_FILENAME: join(directory, "temporal.db"),
  };
  expect(await status(env)).toContain("aube run issue:delivery:server");
  let server = start("server", env);
  await until(env, "aube run issue:delivery:worker");
  let worker = start("worker", env);
  await until(env, "not found");
  const connection = await Connection.connect({ address });
  await new Client({ connection }).workflow.start(issueDelivery, {
    workflowId: workflowId(930012),
    taskQueue,
    args: [{ repo: "Keisei-Akiya/daneel", number: 930012 }],
  });
  await connection.close();
  await until(env, '"phase": "test-preparation"');
  await stop(worker);
  await stop(server);
  server = start("server", env);
  await until(env, "aube run issue:delivery:worker");
  worker = start("worker", env);
  await until(env, '"phase": "test-preparation"');
  await stop(worker);
  await stop(server);
  await rm(directory, { recursive: true, force: true });
}, 180_000);
