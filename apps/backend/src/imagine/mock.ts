import type { ImageGenerator } from "./generator.ts";

// A 1x1 PNG. The mock never runs a model.
const MOCK_PNG = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAwS2OUAAAAABJRU5ErkJggg==",
  ),
  (char) => char.charCodeAt(0),
);

export const createMockGenerator = (delayMs = 150): ImageGenerator => ({
  async generate(_request, onProgress) {
    const steps = 4;
    for (let step = 1; step <= steps; step += 1) {
      await new Promise((resolve) => setTimeout(resolve, delayMs / steps));
      onProgress?.({ step, max: steps });
    }
    return MOCK_PNG;
  },
});
