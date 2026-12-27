import { spawnSync } from "node:child_process";
import { envForDeploy } from "@/tooling/ci-env";
import { environmentFor } from "@/platform/config/environments";

const mode = process.argv[2] === "preview" ? "preview" : "production";

const cf = (args: readonly string[]) => {
  const result = spawnSync("node", ["node_modules/cf/bin/cf", ...args], {
    stdio: "inherit",
    env: envForDeploy(mode, process.env),
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
};

cf([
  "d1",
  "migrations",
  "apply",
  environmentFor(mode).database.id,
  "--dir",
  "platform/database/migrations",
]);
cf(["deploy", "--mode", mode]);
if (mode === "preview") cf(["previews", "deploy"]);
