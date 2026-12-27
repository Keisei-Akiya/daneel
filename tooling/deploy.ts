import { spawnSync } from "node:child_process";

const cf = (args: readonly string[]) => {
  const result = spawnSync(process.execPath, ["node_modules/cf/bin/cf", ...args], {
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
};

cf([
  "d1",
  "migrations",
  "apply",
  "83714e9c-c20b-45dd-8467-f968efcc60e2",
  "--dir",
  "platform/database/migrations",
]);
cf(["deploy"]);
