import type { Seed } from "@daneel/contracts";

/** A request the user can fix. The bff turns it into a 400. */
export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InputError";
  }
}

export const MAX_PROMPT_LENGTH = 1000;
const DEFAULT_PROMPT =
  "Create a natural image using the face image as the identity reference and the clothes/pose image as the clothing and composition reference.";

export const parseSeed = (value: string): Seed | undefined => {
  if (value === "") return undefined;
  if (!/^\d+$/.test(value)) throw new InputError("Seed must be a non-negative integer.");
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new InputError("Seed must be a safely representable non-negative integer.");
  }
  return parsed as Seed;
};

export const validatePrompt = (value: string): string => {
  if (value.length > MAX_PROMPT_LENGTH) {
    throw new InputError(`Prompt must be ${MAX_PROMPT_LENGTH} characters or fewer.`);
  }
  return value.trim() || DEFAULT_PROMPT;
};

export const randomSeed = (): Seed =>
  (crypto.getRandomValues(new Uint32Array(1))[0]! >>> 1) as Seed;

/** What an Imagine Job stores as `input`. */
export type ImagineInput = Readonly<{ seed: Seed; prompt: string }>;
