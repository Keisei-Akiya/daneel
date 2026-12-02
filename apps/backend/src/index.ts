import type { ChatChunk } from "@daneel/contracts";

export async function* generateChat(prompt: string): AsyncGenerator<ChatChunk> {
  for (let i = 0; i < 5; i++) {
    await new Promise((r) => setTimeout(r, 400));
    yield { index: i, text: `${prompt}-${i}` };
  }
}

export { isJobId, toView, transition, type Job } from "./job/job.ts";
export {
  createJobRunner,
  MAX_ACTIVE_AND_PENDING,
  type Artifact,
  type JobRunner,
} from "./job/runner.ts";
export type { ArtifactStore, JobStore } from "./job/ports.ts";
export { createImagine, type Imagine, type ImagineSubmission } from "./imagine/service.ts";
export { InputError, parseSeed, validatePrompt, type ImagineInput } from "./imagine/input.ts";
export type { ImageEditRequest, ImageGenerator, ImageNormalizer } from "./imagine/generator.ts";
export { createMockGenerator } from "./imagine/mock.ts";
export {
  createModalGenerator,
  DEFAULT_MODAL_APP,
  DEFAULT_MODAL_FUNCTION,
} from "./imagine/modal.ts";
