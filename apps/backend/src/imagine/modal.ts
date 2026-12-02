import type { JobProgress } from "@daneel/contracts";
import { isJobProgress } from "../job/progress.ts";
import { InputError } from "./input.ts";
import {
  isPng,
  MAX_OUTPUT_BYTES,
  type ImageEditRequest,
  type ImageGenerator,
} from "./generator.ts";

export const DEFAULT_MODAL_APP = "hermes-qwen-edit-issue28";
export const DEFAULT_MODAL_FUNCTION = "infer";
export const PROGRESS_QUEUE = "hermes-qwen-progress";
const PROGRESS_POLL_MS = 1000;

export type ModalFunction = Readonly<{ remote(args: unknown[]): Promise<unknown> }>;
export type ModalQueue = Readonly<{
  getMany(count: number, options: { partition: string; timeoutMs: number }): Promise<unknown[]>;
}>;
export type ModalQueueResolver = () => Promise<ModalQueue>;
export type ModalFunctionResolver = (app: string, functionName: string) => Promise<ModalFunction>;

const toBase64 = (bytes: Uint8Array): string => {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
};

/** The deployed Modal function takes one JSON string. The key names are its contract. */
export const serializeModalRequest = (request: ImageEditRequest): string =>
  JSON.stringify({
    prompt: request.prompt,
    seed: request.seed,
    face_image: toBase64(request.face),
    clothes_pose_image: toBase64(request.clothesPose),
  });

export const decodeModalPng = (result: unknown): Uint8Array => {
  if (!(result instanceof Uint8Array))
    throw new Error("Modal returned an unsupported result type.");
  if (result.length > MAX_OUTPUT_BYTES || !isPng(result)) {
    throw new Error("Modal returned an invalid PNG result.");
  }
  return result;
};

/** The latest valid progress item in a batch, or undefined. */
export const latestProgress = (items: readonly unknown[]): JobProgress | undefined =>
  items.filter(isJobProgress).at(-1);

const pause = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

/** Relay queue items to `onProgress` until `isDone()`. Best effort: errors never escape. */
const relayProgress = async (
  queue: ModalQueue,
  partition: string,
  onProgress: (progress: JobProgress) => void,
  isDone: () => boolean,
): Promise<void> => {
  while (!isDone()) {
    try {
      const progress = latestProgress(
        await queue.getMany(16, { partition, timeoutMs: PROGRESS_POLL_MS }),
      );
      if (progress && !isDone()) onProgress({ step: progress.step, max: progress.max });
    } catch {
      // An empty queue times out by throwing; other failures only cost a progress update.
      await pause(PROGRESS_POLL_MS / 2);
    }
  }
};

export const createModalGenerator = (
  resolveFunction: ModalFunctionResolver,
  app = DEFAULT_MODAL_APP,
  functionName = DEFAULT_MODAL_FUNCTION,
  resolveQueue?: ModalQueueResolver,
): ImageGenerator => ({
  async generate(request, onProgress) {
    if (!request.prompt.trim()) throw new InputError("Prompt is required for Modal generation.");
    if (!Number.isSafeInteger(request.seed) || request.seed < 0)
      throw new InputError("Seed must be a non-negative safe integer.");
    try {
      const fn = await resolveFunction(app, functionName);
      let done = false;
      const progressId = crypto.randomUUID();
      const watching = onProgress !== undefined && resolveQueue !== undefined;
      if (watching) {
        // Fire and forget: the loop ends itself once `done` is set and never rejects.
        void resolveQueue()
          .then((queue) => relayProgress(queue, progressId, onProgress, () => done))
          .catch(() => undefined);
      }
      try {
        const args = watching
          ? [serializeModalRequest(request), progressId]
          : [serializeModalRequest(request)];
        return decodeModalPng(await fn.remote(args));
      } finally {
        done = true;
      }
    } catch {
      throw new Error("Modal image generation failed.");
    }
  },
});
