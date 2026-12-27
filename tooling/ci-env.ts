const workerPins = [
  "CLOUDFLARE_CI_OVERRIDE_WORKER_NAME",
  "CLOUDFLARE_CI_MATCH_WORKER_TAG",
  "WRANGLER_CI_OVERRIDE_NAME",
  "WRANGLER_CI_MATCH_TAG",
];

export const envForDeploy = (mode: "production" | "preview", env: NodeJS.ProcessEnv) =>
  mode === "preview"
    ? Object.fromEntries(Object.entries(env).filter(([name]) => !workerPins.includes(name)))
    : env;
