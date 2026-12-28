import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./apps/api/main.ts" with { type: "cf-worker" };
import { environmentFor } from "./platform/config/environments.ts";

export default defineConfig(({ mode, isPreview }) => {
  const target = environmentFor(isPreview ? "preview" : mode);
  const isRunnerOnly = !isPreview && mode === "preview";
  const storage = {
    DB: bindings.d1(target.database),
    STORAGE: bindings.r2({ name: target.bucket }),
    GENERATE: bindings.workflow({
      name: target.workflow,
      worker: target.runner,
      exportName: "GenerateImage",
    }),
  };
  return {
    worker: {
      name: isPreview ? "daneel" : target.runner,
      compatibilityDate: "2026-02-24",
      entrypoint,
      workersDev: !isRunnerOnly,
      previewUrls: !isRunnerOnly,
      assets: { notFoundHandling: "single-page-application", runWorkerFirst: ["/api/*"] },
      ...(isPreview
        ? { env: storage }
        : {
            exports: { GenerateImage: exports.workflow({ name: target.workflow }) },
            env: { ...storage, MODAL_URL: bindings.secret(), MODAL_TOKEN: bindings.secret() },
          }),
    },
  };
});
