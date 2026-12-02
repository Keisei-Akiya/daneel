import { InputError, parseSeed, validatePrompt, type ImagineSubmission } from "@daneel/backend";

export const MAX_BODY_BYTES = 34 * 1024 * 1024;

export class PayloadTooLarge extends Error {}
export class UploadTimeout extends Error {}

const IMAGE_FIELDS: ReadonlySet<string> = new Set(["face", "clothesPose"]);
const TEXT_FIELDS: ReadonlySet<string> = new Set(["prompt", "seed"]);

const concat = (chunks: readonly Uint8Array[], size: number): Uint8Array<ArrayBuffer> => {
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.length;
  }
  return body;
};

/** Read the request body with a byte cap and an overall deadline. */
export const readBoundedBody = async (
  request: Request,
  timeoutMs: number,
): Promise<Uint8Array<ArrayBuffer>> => {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    void request.body?.cancel().catch(() => undefined);
    throw new PayloadTooLarge();
  }
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new UploadTimeout()), timeoutMs);
  });
  try {
    for (;;) {
      const next = await Promise.race([reader.read(), deadline]);
      if (next.done) return concat(chunks, size);
      size += next.value.length;
      if (size > MAX_BODY_BYTES) throw new PayloadTooLarge();
      chunks.push(next.value);
    }
  } catch (error) {
    void reader.cancel().catch(() => undefined);
    throw error;
  } finally {
    clearTimeout(timer);
  }
};

const readForm = async (body: Uint8Array<ArrayBuffer>, contentType: string): Promise<FormData> => {
  try {
    return await new Response(body, { headers: { "content-type": contentType } }).formData();
  } catch {
    throw new InputError("Expected a valid multipart form.");
  }
};

/** Accept exactly the two image fields plus the optional prompt/seed text fields. */
export const parseSubmission = async (
  body: Uint8Array<ArrayBuffer>,
  contentType: string,
): Promise<ImagineSubmission> => {
  const form = await readForm(body, contentType);
  const files = new Map<string, File>();
  const fields = new Map<string, string>();
  for (const [name, value] of form.entries()) {
    if (typeof value !== "string") {
      if (!IMAGE_FIELDS.has(name) || files.has(name))
        throw new InputError("Unexpected or duplicate image field.");
      files.set(name, value);
    } else {
      if (!TEXT_FIELDS.has(name) || fields.has(name))
        throw new InputError("Unexpected or duplicate form field.");
      fields.set(name, value);
    }
  }
  const face = files.get("face");
  const clothesPose = files.get("clothesPose");
  if (files.size !== 2 || !face || !clothesPose)
    throw new InputError("Provide exactly two images: face and clothes/pose.");
  return {
    face: new Uint8Array(await face.arrayBuffer()),
    clothesPose: new Uint8Array(await clothesPose.arrayBuffer()),
    seed: parseSeed(fields.get("seed") ?? ""),
    prompt: validatePrompt(fields.get("prompt") ?? ""),
  };
};
