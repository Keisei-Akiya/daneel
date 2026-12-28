import { MAX_IMAGE_BYTES } from "@/modules/profile/domain";

export type ContentLengthVerdict = "ok" | "length-required" | "invalid-length" | "too-large";

export const checkProfileContentLength = (header: string | undefined): ContentLengthVerdict => {
  if (header === undefined) return "length-required";
  if (!/^\d+$/.test(header)) return "invalid-length";
  const length = Number(header);
  if (!Number.isSafeInteger(length)) return "invalid-length";
  return length > MAX_IMAGE_BYTES + 64 * 1024 ? "too-large" : "ok";
};
