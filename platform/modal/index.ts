import { env } from "cloudflare:workers";

export type ModalFailure = { ok: false; classification: "transient" | "permanent"; error: string };

export type ModalStart = { ok: true; callId: string } | ModalFailure;

export type ModalPoll =
  | { ok: true; done: false }
  | { ok: true; done: true; bytes: ArrayBuffer }
  | ModalFailure;

const failure = (classification: ModalFailure["classification"], error: string): ModalFailure => ({
  ok: false,
  classification,
  error,
});

const post = async (body: unknown): Promise<{ ok: true; response: Response } | ModalFailure> => {
  const endpoint = String(env.MODAL_URL ?? "");
  const token = String(env.MODAL_TOKEN ?? "");
  if (!endpoint) return failure("permanent", "MODAL_URL is not configured");
  if (!token) return failure("permanent", "MODAL_TOKEN is not configured");
  try {
    const response = await globalThis.fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    if (response.ok) return { ok: true, response };
    const retryable = response.status === 429 || response.status >= 500;
    return failure(retryable ? "transient" : "permanent", `Modal returned HTTP ${response.status}`);
  } catch (error) {
    return failure("transient", error instanceof Error ? error.message : "Modal request failed");
  }
};

export const startModal = async (workflow: unknown): Promise<ModalStart> => {
  const sent = await post({ workflow });
  if (!sent.ok) return sent;
  const body = (await sent.response.json().catch(() => ({}))) as { callId?: unknown };
  return typeof body.callId === "string"
    ? { ok: true, callId: body.callId }
    : failure("permanent", "Modal did not return a call id");
};

export const pollModal = async (callId: string): Promise<ModalPoll> => {
  const sent = await post({ callId });
  if (!sent.ok) return sent;
  return sent.response.status === 202
    ? { ok: true, done: false }
    : { ok: true, done: true, bytes: await sent.response.arrayBuffer() };
};
