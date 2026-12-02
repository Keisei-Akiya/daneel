import {
  createImagine,
  createJobRunner,
  createMockGenerator,
  DEFAULT_MODAL_APP,
  DEFAULT_MODAL_FUNCTION,
  type ImageGenerator,
  type ImageNormalizer,
} from "@daneel/backend";
import { Hono } from "hono";
import { env } from "void/env";
import { createImagineRoutes } from "./routes.ts";
import { d1JobStore, r2ArtifactStore } from "./stores.ts";

const UPLOAD_TIMEOUT_MS = 30_000;
const LOOPBACK_HOSTS = ["127.0.0.1", "localhost"] as const;

const splitHosts = (value: string | undefined): readonly string[] =>
  (value ?? "")
    .split(",")
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);

// The Node-only adapters are imported lazily so the Worker bundle can leave them out.
const loadNode = () => import("@daneel/backend/node");

const createGenerator = (): ImageGenerator =>
  env.IMAGINE_GENERATOR === "modal"
    ? {
        generate: async (request, onProgress) =>
          (await loadNode())
            .createAuthenticatedModalGenerator(
              env.MODAL_APP_NAME ?? DEFAULT_MODAL_APP,
              env.MODAL_FUNCTION_NAME ?? DEFAULT_MODAL_FUNCTION,
            )
            .generate(request, onProgress),
      }
    : createMockGenerator();

const normalize: ImageNormalizer = async (source) => (await loadNode()).normalizePng(source);

const createImagineRuntime = () => {
  const runner = createJobRunner(d1JobStore, r2ArtifactStore);
  return createImagineRoutes({
    imagine: createImagine(runner, createGenerator(), normalize),
    runner,
    trustedHosts: new Set([...LOOPBACK_HOSTS, ...splitHosts(env.IMAGINE_ALLOWED_HOSTS)]),
    uploadTimeoutMs: UPLOAD_TIMEOUT_MS,
  });
};

// `env` is only readable while a request runs, so the runtime is built on the first one.
// The Job queue lives in it, so it is built once per isolate.
let runtime: ReturnType<typeof createImagineRuntime> | undefined;

export const imagineRoutes = new Hono().all("*", (c) =>
  (runtime ??= createImagineRuntime()).fetch(c.req.raw),
);
