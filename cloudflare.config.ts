import { bindings, defineConfig, triggers } from "cf/config";
import * as entrypoint from "./apps/api/main.ts" with { type: "cf-worker" };
import { environmentFor } from "./platform/config/environments.ts";

export default defineConfig(({ mode }) => {
  const target = environmentFor(mode);
  return {
    worker: {
      name: target.worker,
      compatibilityDate: "2026-02-24",
      entrypoint,
      workersDev: true,
      previewUrls: target.previewUrls,
      assets: { notFoundHandling: "single-page-application", runWorkerFirst: ["/api/*"] },
      triggers: [
        triggers.queue({
          name: target.queue,
          maxBatchSize: 10,
          maxBatchTimeout: 5,
          maxRetries: 5,
          retryDelay: 15,
        }),
      ],
      env: {
        DB: bindings.d1(target.database),
        STORAGE: bindings.r2({ name: target.bucket }),
        JOBS: bindings.queue({ name: target.queue }),
        MODAL_URL: bindings.secret(),
        MODAL_TOKEN: bindings.secret(),
      },
    },
  };
});
