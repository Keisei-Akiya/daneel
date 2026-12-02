import type { Job } from "../job/job.ts";
import type { JobRunner } from "../job/runner.ts";
import type { ImageGenerator, ImageNormalizer } from "./generator.ts";
import { randomSeed, type ImagineInput } from "./input.ts";
import type { Seed } from "@daneel/contracts";

/** Already parsed by the HTTP boundary. */
export type ImagineSubmission = Readonly<{
  face: Uint8Array;
  clothesPose: Uint8Array;
  seed: Seed | undefined;
  prompt: string;
}>;

export type Imagine = Readonly<{
  /** Resolves `undefined` when the Job queue is full. */
  submit(prepare: () => Promise<ImagineSubmission>): Promise<Job | undefined>;
}>;

// Imagine knows Jobs. It does not know Threads (GLOSSARY, ADR 0022).
export const createImagine = (
  runner: JobRunner,
  generator: ImageGenerator,
  normalize: ImageNormalizer,
): Imagine => {
  // Image decoding is serialized to bound peak memory.
  let imageWork: Promise<unknown> = Promise.resolve();
  const normalizeSerially = (source: Uint8Array): Promise<Uint8Array> => {
    const operation = imageWork.then(() => normalize(source));
    imageWork = operation.catch(() => undefined);
    return operation;
  };

  return Object.freeze({
    submit: (prepare) =>
      runner.admit(async () => {
        const submitted = await prepare();
        const face = await normalizeSerially(submitted.face);
        const clothesPose = await normalizeSerially(submitted.clothesPose);
        const input: ImagineInput = {
          seed: submitted.seed ?? randomSeed(),
          prompt: submitted.prompt,
        };
        return {
          kind: "imagine",
          input,
          run: async (report) => ({
            bytes: await generator.generate({ ...input, face, clothesPose }, report),
            contentType: "image/png",
          }),
        };
      }),
  });
};
