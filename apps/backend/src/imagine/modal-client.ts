import { ModalClient } from "modal";
import {
  createModalGenerator,
  DEFAULT_MODAL_APP,
  DEFAULT_MODAL_FUNCTION,
  PROGRESS_QUEUE,
} from "./modal.ts";
import type { ImageGenerator } from "./generator.ts";

// Not exported from the package index: `modal` is the Node SDK, and whether it runs
// inside a Worker is unverified (ADR 0022).
export const createAuthenticatedModalGenerator = (
  app = DEFAULT_MODAL_APP,
  functionName = DEFAULT_MODAL_FUNCTION,
): ImageGenerator => {
  const client = new ModalClient();
  return createModalGenerator(
    async (appName, fnName) => client.functions.fromName(appName, fnName),
    app,
    functionName,
    () => client.queues.fromName(PROGRESS_QUEUE, { createIfMissing: true }),
  );
};
