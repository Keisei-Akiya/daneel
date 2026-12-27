import { expect, test } from "bun:test";
import { envForDeploy } from "@/tooling/ci-env";

const env = {
  CLOUDFLARE_CI_OVERRIDE_WORKER_NAME: "daneel",
  CLOUDFLARE_CI_MATCH_WORKER_TAG: "tag",
  WRANGLER_CI_OVERRIDE_NAME: "daneel",
  WRANGLER_CI_MATCH_TAG: "tag",
  PATH: "/bin",
};

test("プレビューは CI が指定する本番の Worker を引き継がない", () => {
  expect(envForDeploy("preview", env)).toEqual({ PATH: "/bin" });
});

test("本番は環境を変えない", () => {
  expect(envForDeploy("production", env)).toEqual(env);
});
