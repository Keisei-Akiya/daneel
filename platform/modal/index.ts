import { env } from "cloudflare:workers";

export type ModalResult =
  | { ok: true; bytes: ArrayBuffer }
  | { ok: false; classification: "transient" | "permanent"; error: string };

export const runModal = async (workflow: unknown): Promise<ModalResult> => {
  const endpoint = String(env.MODAL_URL ?? "");
  const token = String(env.MODAL_TOKEN ?? "");
  if (!endpoint)
    return { ok: false, classification: "permanent", error: "MODAL_URL is not configured" };
  if (!token)
    return { ok: false, classification: "permanent", error: "MODAL_TOKEN is not configured" };
  try {
    const response = await globalThis.fetch(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ workflow }),
    });
    if (!response.ok) {
      const classification =
        response.status === 429 || response.status >= 500 ? "transient" : "permanent";
      return { ok: false, classification, error: `Modal returned HTTP ${response.status}` };
    }
    return { ok: true, bytes: await response.arrayBuffer() };
  } catch (error) {
    return {
      ok: false,
      classification: "transient",
      error: error instanceof Error ? error.message : "Modal request failed",
    };
  }
};
