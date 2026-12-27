import { spawnSync } from "node:child_process";
import { environmentFor } from "@/platform/config/environments";

const cf = (args: readonly string[]) => {
  const result = spawnSync("node", ["node_modules/cf/bin/cf", ...args], {
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
};

const mode = process.argv[2] === "preview" ? "preview" : "production";

cf([
  "d1",
  "migrations",
  "apply",
  environmentFor(mode).database.id,
  "--dir",
  "platform/database/migrations",
]);
cf(["deploy", "--mode", mode]);
