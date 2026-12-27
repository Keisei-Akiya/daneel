import { bindings, defineConfig, triggers } from "cf/config";
import * as entrypoint from "./apps/api/main.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "daneel",
    compatibilityDate: "2026-02-24",
    entrypoint,
    workersDev: true,
    previewUrls: true,
    assets: { notFoundHandling: "single-page-application", runWorkerFirst: ["/api/*"] },
    triggers: [
      triggers.queue({
        name: "daneel-jobs",
        maxBatchSize: 10,
        maxBatchTimeout: 5,
        maxRetries: 5,
        retryDelay: 15,
      }),
    ],
    env: {
      DB: bindings.d1({ name: "daneel-db", id: "83714e9c-c20b-45dd-8467-f968efcc60e2" }),
      STORAGE: bindings.r2({ name: "daneel-storage" }),
      JOBS: bindings.queue({ name: "daneel-jobs" }),
      MODAL_URL: bindings.secret(),
      MODAL_TOKEN: bindings.secret(),
    },
  },
});
