export const MAX_ARTIFACT_BYTES = 32 * 1024 * 1024;

const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/webp", "application/json"] as const;

export type UploadVerdict = "ok" | "length-required" | "too-large" | "type-not-allowed";

export const checkUpload = (
  contentLength: string | undefined,
  contentType: string | undefined,
): UploadVerdict => {
  const length =
    contentLength === undefined || !/^\d+$/.test(contentLength) ? undefined : Number(contentLength);
  if (length === undefined) return "length-required";
  if (length > MAX_ARTIFACT_BYTES) return "too-large";
  const type = contentType?.split(";")[0]?.trim().toLowerCase();
  return ALLOWED_TYPES.some((t) => t === type) ? "ok" : "type-not-allowed";
};
