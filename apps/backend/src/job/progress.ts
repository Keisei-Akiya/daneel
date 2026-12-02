import type { JobProgress } from "@daneel/contracts";

export const isJobProgress = (value: unknown): value is JobProgress => {
  if (typeof value !== "object" || value === null) return false;
  const { step, max } = value as Record<string, unknown>;
  return (
    typeof step === "number" &&
    typeof max === "number" &&
    Number.isInteger(step) &&
    Number.isInteger(max) &&
    step >= 0 &&
    step <= max &&
    max >= 1 &&
    max <= 1000
  );
};
